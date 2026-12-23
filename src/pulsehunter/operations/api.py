"""Loopback console. Never mount the trusted-lab registration or callback routes here."""

import argparse
import asyncio
import hashlib
import json
import logging
import os
import secrets
import time
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from starlette.middleware.base import RequestResponseEndpoint
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .engine import authorize, current, event, inject, require, sample, seed, uid
from .observer import Reading
from .procedures import CATALOG, SCENARIOS, Record, anomaly, compare, faults, hardware, snapshot
from .readiness import STEPS, submit
from .reconciliation import confirm, observe
from .store import Store, log, save
from .technician import configured, investigate, observations

STATIC = Path(__file__).parents[1] / "static" / "console"
logger = logging.getLogger(__name__)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Enrollment(Strict):
    code: str = Field(min_length=24, max_length=128)
    name: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$")


class Question(Strict):
    device: str
    question: str = Field(min_length=1, max_length=500)
    ai: bool = False


class Command(Strict):
    op: Literal[
        "scenario",
        "pause",
        "reset",
        "approve",
        "confirm",
        "escalate",
        "review",
        "policy",
        "stop",
        "run",
        "unschedule",
        "baseline",
        "group",
        "invite",
        "revoke",
        "connect",
        "assign",
        "candidate",
    ]
    key: str = Field(pattern=r"^[A-Za-z0-9-]{16,64}$")
    target: str = Field(default="", max_length=100)
    option: str = Field(default="", max_length=80)
    level: int = Field(default=1, ge=0, le=4)
    rate: float = Field(default=60, ge=0, le=10000)
    minutes: int = Field(default=0, ge=0, le=1440)
    steps: list[str] = Field(default_factory=list, max_length=7)
    critical: bool = True


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def public(s: Record, role: str) -> Record:
    s.pop("identity")
    s.pop("invites")
    for d in s["devices"].values():
        d.update(faults=faults(d), hardware=hardware(d), delta=compare(d), trend=anomaly(d))
    s.update(
        role=role,
        catalog={k: v.public() for k, v in CATALOG.items()},
        scenarios=SCENARIOS,
        checks=STEPS,
        provider=configured() is not None,
    )
    return s


def command(store: Store, cmd: Command, role: str) -> Record:
    op, x, option = cmd.op, cmd.target, cmd.option
    if role != "Administrator" and not (
        role == "Operator"
        and op in {"approve", "confirm", "escalate", "run", "stop"}
        and not (op == "run" and cmd.minutes)
        and (op != "stop" or option == "on")
    ):
        raise HTTPException(403, "Administrator permission required")
    fingerprint = digest(cmd.model_dump_json())
    with store.transaction() as (db, s):
        prior = (
            db.execute(text("SELECT * FROM receipts WHERE key=:key"), dict(key=cmd.key))
            .mappings()
            .first()
        )
        if prior:
            require(
                prior["fingerprint"] == fingerprint and prior["actor"] == role,
                "Conflicting operation key",
            )
            return dict(json.loads(prior["result"]))
        now = time.time()
        result: Record = {}
        d = s["devices"].get(x)
        match op:
            case "scenario":
                case = inject(s, option, now, x)
                result["case"] = case["id"]
                if option == "workflow" and not s["policy"]["stop"]:
                    from .readiness import DEFAULT

                    run = submit(
                        db,
                        s,
                        dict(
                            name="Dispatch validation",
                            scope=case["targets"][0],
                            steps=DEFAULT,
                            critical=True,
                        ),
                        now,
                    )
                    case["run"] = run["id"]
                    event(
                        case,
                        "Readiness check queued",
                        "Dispatch validation · business critical",
                        now,
                    )
            case "pause":
                require(s["demo"], "Demo only")
                s["paused"] = option == "on"
            case "reset":
                require(
                    s["demo"]
                    and option == "confirm"
                    and all(r["status"] != "Queued" for r in s["runs"]),
                    "Wait for active checks to finish",
                )
                revision = s["revision"]
                stopped = s["policy"]["stop"]
                db.execute(text("DELETE FROM readiness_archive"))
                s = seed(True, s["org"])
                s["revision"] = revision
                s["policy"]["stop"] = stopped
            case "approve" | "confirm" | "escalate" | "review":
                c = next((i for i in s["cases"] if i["id"] == x), None)
                if c is None:
                    raise ValueError("Case not found")
                if op == "confirm":
                    confirm(s, c, option, role, now)
                elif op == "approve":
                    require(option == c["action"], "Review the current proposal")
                    authorize(s, c, role, now)
                elif op == "review":
                    require(
                        c["status"] == "Verified"
                        and CATALOG[c["kind"]].risk == "Low"
                        and c["attempts"] == 1
                        and s["demo"],
                        "Verified low-risk primary procedure required",
                    )
                    s["approved"][c["kind"]] = dict(
                        version=c["version"], at=now, by=role, source=c["id"]
                    )
                    event(c, "Reviewed for reuse", f"Version {c['version']} · {role}", now)
                else:
                    require(c["status"] == "Approval", "No pending proposal")
                    c.update(status="Escalated", action=None)
                    event(
                        c,
                        "Escalated by operator",
                        "No action executed. Awaiting human review.",
                        now,
                    )
            case "policy":
                require(s["demo"] or cmd.level <= 1, "Observation only")
                s["policy"].update(level=cmd.level, minutes=cmd.minutes, rate=cmd.rate)
            case "stop":
                require(option in ("on", "off"), "Select a state")
                s["policy"]["stop"] = option == "on"
            case "run":
                require(
                    option.strip() and (not cmd.minutes or cmd.minutes >= 5),
                    "Name and interval required",
                )
                plan = dict(scope=x, name=option, steps=cmd.steps, critical=cmd.critical)
                result["run"] = submit(db, s, plan, now)["id"]
                if cmd.minutes:
                    require(len(s["schedules"]) < 12, "Schedule limit reached")
                    s["schedules"].append(
                        dict(id=uid(), plan=plan, minutes=cmd.minutes, next=now + 60 * cmd.minutes)
                    )
            case "unschedule":
                require(any(p["id"] == x for p in s["schedules"]), "Schedule not found")
                s["schedules"] = [p for p in s["schedules"] if p["id"] != x]
            case "baseline":
                require(
                    d and d["online"] and not faults(d) and not current(s, x),
                    "Device must be healthy and online",
                )
                d["baseline"] = {**snapshot(d), "time": now}
                d["changes"].insert(0, dict(at=now, text="Healthy baseline captured"))
            case "group":
                require(d and option in ("Standard", "Pilot"), "Unknown group")
                d["group"] = option
                d["changes"].insert(0, dict(at=now, text="Group · " + option))
            case "candidate":
                from .deployment import validate_candidate

                s.setdefault("reports", {})[x] = validate_candidate(s, x, option, now)
            case "assign":
                require(
                    d and not d["sim"] and option.count("|") == 1,
                    "Choose a location and department",
                )
                location, department = (v.strip() for v in option.split("|"))
                require(
                    location
                    and department
                    and all(
                        v.replace(" ", "").replace("-", "").isalnum()
                        and len(v) <= 32
                        and v not in ("All", "Standard", "Pilot")
                        for v in (location, department)
                    ),
                    "Use a location and department of up to 32 letters or numbers",
                )
                d.update(location=location, department=department)
                d["changes"].insert(0, dict(at=now, text=f"Assigned to {location} · {department}"))
            case "connect":
                require(d and s["demo"] and not s["paused"], "Demo only")
                d["online"] = option == "on"
                d["last"] = now
            case "invite":
                require(not s["demo"], "Enrollment disabled in demo")
                code = secrets.token_urlsafe(32)
                s["invites"] = {k: v for k, v in s["invites"].items() if v > now}
                s["invites"][digest(code)] = now + 600
                result["code"] = code
            case "revoke":
                require(d and not d["sim"], "Observer required")
                s["identity"] = {k: v for k, v in s["identity"].items() if v != x}
                d.update(online=False, revoked=True)
        if op in ("policy", "pause", "stop"):
            for case in s["cases"]:
                if case["status"] == "Queued":
                    case.update(status="Approval", auto=False)
                    event(
                        case,
                        "Authorization cancelled",
                        "Policy or suspension changed. Review again.",
                        now,
                    )
        activity = "Human-confirmed resolution" if op == "confirm" else op + " " + option
        log(db, role, activity, str(x or result.get("case", result.get("run", ""))))
        db.execute(
            text("INSERT INTO receipts VALUES (:key,:actor,:fp,:result)"),
            dict(
                key=cmd.key,
                actor=role,
                fp=fingerprint,
                result=json.dumps({} if op == "invite" else result),
            ),
        )
        save(db, s)
        return result


def create_app(
    path: Path,
    *,
    demo: bool,
    org: str = "Northstar Logistics",
    credentials: dict[str, str] | None = None,
    host: str = "",
) -> FastAPI:
    credentials = credentials or {}
    if not demo:
        require(
            "Administrator" in credentials
            and all(len(v) >= 32 for v in credentials.values())
            and len(set(credentials.values())) == len(credentials),
            "Use distinct random role keys of at least 32 characters",
        )
    store = Store(path, demo, org)

    async def maintain() -> None:
        while True:
            try:
                await asyncio.to_thread(store.tick)
            except Exception:
                logger.exception("Operations worker failed")
            await asyncio.sleep(1)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        task = asyncio.create_task(maintain())
        try:
            yield
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            store.engine.dispose()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.store = store
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=["localhost", "127.0.0.1"] + ([host] if host and not demo else []),
    )

    @app.middleware("http")
    async def guard(request: Request, call_next: RequestResponseEndpoint) -> Response:
        origin = request.headers.get("origin")
        if request.url.hostname not in ("localhost", "127.0.0.1") and request.url.scheme != "https":
            return JSONResponse({"detail": "HTTPS required"}, 403)
        if origin and origin != f"{request.url.scheme}://{request.headers.get('host')}":
            return JSONResponse({"detail": "Cross-origin request blocked"}, 403)
        if request.method == "POST":
            length = request.headers.get("content-length", "")
            if not length.isdigit() or len(length) > 6 or int(length) > 65536:
                return JSONResponse({"detail": "Invalid body length"}, 413)
            if request.headers.get("content-type", "").split(";")[0] != "application/json":
                return JSONResponse({"detail": "JSON required"}, 415)
        response = await call_next(request)
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
                "Referrer-Policy": "no-referrer",
            }
        )
        return response

    def role(request: Request) -> str:
        if not demo:
            header = request.headers.get("authorization", "")
            for name, key in credentials.items():
                if secrets.compare_digest(header.encode(), ("Bearer " + key).encode()):
                    return name
            raise HTTPException(401, "Sign in with a role key")
        if request.headers.get("x-pulse") != "console":
            raise HTTPException(403, "Use the local demo console")
        return "Administrator"

    @app.exception_handler(ValueError)
    async def conflict(_: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, 409)

    @app.get("/api/state", response_model=None)
    def state(
        response: Response, revision: int = -1, actor: str = Depends(role)
    ) -> Response | Record:
        if revision == store.revision():
            return Response(status_code=204)
        return public(store.read(), actor)

    @app.get("/api/runs/{run_id}")
    def report(run_id: str, actor: str = Depends(role)) -> Record:
        result = store.report(run_id)
        if result is None:
            raise HTTPException(404, "Readiness evidence unavailable")
        return result

    @app.post("/api/action")
    def action(cmd: Command, actor: str = Depends(role)) -> Record:
        return command(store, cmd, actor)

    @app.post("/api/ask", response_model=None)
    def ask(
        q: Question, stream: bool = False, actor: str = Depends(role)
    ) -> Record | StreamingResponse:
        s = store.read()
        require(s["policy"]["level"] > 0, "Observe only")
        require(q.device in s["devices"], "Select a device")
        device = s["devices"][q.device]
        provider = configured() if q.ai else None
        if not stream:
            return investigate(s, device, q.question, provider)

        def stream_events() -> Iterator[str]:
            checked = []
            for line in observations(device):
                checked.append(line)
                yield json.dumps({"line": line}) + "\n"
            result = investigate(s, device, q.question, provider, checked)
            yield json.dumps({"result": result}) + "\n"

        return StreamingResponse(stream_events(), media_type="application/x-ndjson")

    @app.post("/api/enroll")
    def enroll(payload: Enrollment) -> Record:
        if demo:
            raise HTTPException(403, "Isolated demo")
        with store.transaction() as (db, s):
            now = time.time()
            if s["invites"].pop(digest(payload.code), 0) <= now:
                raise HTTPException(403, "Invalid or expired invitation")
            require(
                all(
                    d["name"].lower() != payload.name.lower() or d.get("revoked")
                    for d in s["devices"].values()
                ),
                "Name in use",
            )
            key = uid()
            token = secrets.token_urlsafe(32)
            s["identity"][digest(token)] = key
            s["devices"][key] = dict(
                id=key,
                name=payload.name,
                sim=False,
                online=False,
                kind="Windows",
                model="Windows observer",
                location="Unassigned",
                department="Unassigned",
                group="Standard",
                history=[],
                changes=[],
                last=now,
                os="Awaiting sample",
                cpu=0,
                ram=0,
                free=100,
                baseline={},
            )
            log(db, "Observer", "Enrolled", key)
            save(db, s)
            return {"token": token, "id": key}

    @app.post("/api/reading")
    def reading(payload: Reading, request: Request) -> Record:
        with store.transaction() as (db, s):
            authorization = request.headers.get("authorization", "")
            key = s["identity"].get(digest(authorization.removeprefix("Bearer ")))
            if demo or not key or not authorization.startswith("Bearer "):
                raise HTTPException(403, "Invalid device")
            d = s["devices"][key]
            now = time.time()
            previous = snapshot(d)
            d.update(payload.model_dump(), online=True)
            sample(d, now)
            if any(previous.get(k) != v for k, v in snapshot(d).items() if k not in ("cpu", "ram")):
                d["changes"].insert(
                    0,
                    dict(
                        at=now,
                        text="Updated · "
                        + ", ".join(
                            k
                            for k, v in snapshot(d).items()
                            if previous.get(k) != v and k not in ("cpu", "ram")
                        ),
                    ),
                )
                d["changes"] = d["changes"][:60]
            observe(s, d)
            save(db, s)
            return {"received": True}

    @app.get("/")
    def home() -> FileResponse:
        return FileResponse(STATIC / "index.html")

    app.mount("/console", StaticFiles(directory=STATIC, check_dir=False))
    return app


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--db", type=Path)
    args = parser.parse_args()
    path = args.db or Path(".console") / ("demo.sqlite3" if args.demo else "observer.sqlite3")
    keys = {
        name: os.environ["PH_" + key]
        for name, key in (
            ("Administrator", "ADMIN_KEY"),
            ("Operator", "OPERATOR_KEY"),
            ("Viewer", "VIEWER_KEY"),
        )
        if os.environ.get("PH_" + key)
    }
    app = create_app(
        path,
        demo=args.demo,
        org="Northstar Logistics" if args.demo else os.getenv("PH_ORG", "My organization"),
        credentials=keys,
        host=os.getenv("PH_HOST", ""),
    )
    uvicorn.run(app, host="127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
