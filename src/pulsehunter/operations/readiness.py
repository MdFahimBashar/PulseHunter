"""Run ordered evidence checks through the existing reservation and lease engine."""

import time
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from pulsehunter.core.config import Settings
from pulsehunter.core.time import utc_now
from pulsehunter.models.domain import Device, DeviceStatus, TestSuite
from pulsehunter.schemas.agent import AgentExecutionRequest, AgentExecutionResponse, AgentOutcome
from pulsehunter.schemas.api import RunCreate
from pulsehunter.services.execution import JobExecutor
from pulsehunter.services.maintenance import reconcile_dispatchable_jobs
from pulsehunter.services.runs import NoAvailableDevicesError, create_run, load_run

from .engine import require, uid
from .procedures import Record, held, probe

STEPS = {
    "online": "Heartbeat",
    "dns": "Resolve warehouse",
    "app": "Inventory lookup",
    "workflow": "Scan barcode",
    "print": "Print label",
    "capacity": "Storage headroom",
    "service": "Spooler status",
}
DEFAULT = ["online", "dns", "app", "workflow", "print"]
CONFIG = Settings(environment="test", heartbeat_timeout_seconds=90)


def evaluate(d: Record, steps: list[str]) -> list[Record]:
    results: list[Record] = []
    blocked = False
    for step in steps:
        if blocked:
            results.append(dict(name=STEPS[step], state="Skipped", detail="Dependency failed"))
            continue
        if step == "online":
            ok, detail = d["online"], "Fresh heartbeat" if d["online"] else "Device offline"
        elif held(d):
            ok, detail = False, "Suspended for hardware review"
        elif step == "capacity":
            ok, detail = d["free"] >= 10, f"{d['free']}% free"
        elif step == "service":
            ok, detail = (
                d.get("spooler") is True,
                "Running" if d.get("spooler") else "Stopped or unknown",
            )
        else:
            ok, detail = probe(d, step)
        blocked = not ok
        results.append(dict(name=STEPS[step], state="Passed" if ok else "Failed", detail=detail))
    return results


class SnapshotClient:
    """The endpoint is only an opaque local key. No URL is dereferenced."""

    def __init__(self, devices: Record):
        self.devices = devices

    def execute(
        self, endpoint_url: str, request: AgentExecutionRequest, *, timeout_seconds: float
    ) -> AgentExecutionResponse:
        start = time.monotonic()
        device = self.devices[endpoint_url]
        result = evaluate(device, request.suite_definition["steps"])
        passed = all(r["state"] == "Passed" for r in result)
        return AgentExecutionResponse(
            job_id=request.job_id,
            outcome=AgentOutcome.PASSED if passed else AgentOutcome.FAILED,
            duration_ms=(time.monotonic() - start) * 1000,
            result={"steps": result},
            error_message=None if passed else "Readiness gate failed",
        )


def members(s: Record, scope: str) -> list[Record]:
    return [
        d
        for d in s["devices"].values()
        if not d.get("revoked")
        and (scope == "All" or scope in (d["group"], d["department"], d["location"], d["id"]))
    ]


def submit(session: Session, s: Record, plan: Record, now: float) -> Record:
    require(not s["paused"] and not s["policy"]["stop"], "Checks suspended")
    devices = members(s, plan["scope"])
    require(devices, "No matching devices")
    steps = plan["steps"]
    require(
        1 <= len(steps) <= len(STEPS)
        and steps[0] == "online"
        and len(set(steps)) == len(steps)
        and set(steps) <= STEPS.keys(),
        "Invalid check sequence",
    )
    require(
        s["demo"] or set(steps) <= {"online", "capacity", "service"},
        "Physical agents are observation only",
    )
    ids = []
    existing = {d.name: d for d in session.scalars(select(Device))}
    skipped = []
    for d in devices:
        if not d["online"]:
            skipped.append(dict(device=d["id"], steps=evaluate(d, steps)))
            continue
        row = existing.get(d["id"])
        if row is None:
            row = Device(
                name=d["id"],
                device_type="snapshot",
                endpoint_url=d["id"],
                status=DeviceStatus.ONLINE,
            )
            session.add(row)
        elif row.status == DeviceStatus.OFFLINE:
            row.status = DeviceStatus.ONLINE
        row.last_heartbeat_at = utc_now()
        session.flush()
        ids.append(row.id)
    run_id = ""
    if ids:
        suite = TestSuite(
            name=plan["name"],
            slug="readiness-" + uid(),
            description="Ordered local checks",
            definition={"steps": steps},
        )
        session.add(suite)
        session.flush()
        try:
            run, _ = create_run(
                session,
                RunCreate(test_suite_id=suite.id, device_ids=ids),
                heartbeat_timeout_seconds=90,
            )
        except NoAvailableDevicesError as exc:
            raise ValueError("A device is currently reserved") from exc
        run_id = str(run.id)
    rec = dict(
        id=run_id or uid(),
        at=now,
        plan=plan,
        results=skipped,
        status="Queued" if ids else "Failed",
        targets=[d["id"] for d in devices],
    )
    s["runs"].insert(0, rec)
    s["runs"] = [r for i, r in enumerate(s["runs"]) if i < 50 or r["status"] == "Queued"]
    return rec


def dispatch(factory: sessionmaker[Session], s: Record) -> None:
    with factory() as db:
        jobs = reconcile_dispatchable_jobs(db, CONFIG)
    worker = JobExecutor(factory, SnapshotClient(s["devices"]), CONFIG, lambda *_: None)
    for job_id in jobs:
        worker.execute(job_id, worker_task_id=uid())


def aggregate(db: Session, s: Record) -> bool:
    dirty = False
    for record in s["runs"]:
        if record["status"] != "Queued":
            continue
        run = load_run(db, uuid.UUID(record["id"]))
        if run.status.value not in ("passed", "failed"):
            continue
        offline = bool(record["results"])
        for j in run.jobs:
            steps = (j.result or {}).get("steps") or [
                dict(name="Execution", state="Failed", detail=j.error_message or "No result")
            ]
            record["results"].append(dict(device=j.device.name, steps=steps))
        record["status"] = "Passed" if run.status.value == "passed" and not offline else "Failed"
        dirty = True
    return dirty
