"""Incident transitions. A single transaction holds the local virtual device lease."""

import random
import time
import uuid
from copy import deepcopy
from typing import Any

from .procedures import (
    CATALOG,
    SCENARIOS,
    Record,
    compare,
    corrective,
    evidence,
    faults,
    held,
    probe,
    snapshot,
)


def uid() -> str:
    return uuid.uuid4().hex


def require(condition: Any, reason: str) -> None:
    if not condition:
        raise ValueError(reason)


def event(case: Record, title: str, detail: str, at: float) -> None:
    case["events"].append(dict(title=title, detail=detail, at=at))


def sample(d: Record, now: float) -> None:
    d["last"] = now
    d["history"] = (d["history"] + [dict(at=now, cpu=d["cpu"], ram=d["ram"], free=d["free"])])[-48:]


def current(s: Record, device: str) -> list[Record]:
    """All open cases, including those awaiting independent verification."""
    return [c for c in s["cases"] if c["closed"] is None and device in c["targets"]]


def detect(s: Record, targets: list[str], kind: str, at: float) -> Record:
    devices = [s["devices"][x] for x in targets]
    require(all(d["online"] and kind in faults(d) for d in devices), "No current evidence")
    spec = CATALOG[kind]
    ready = all(d["sim"] and not held(d) for d in devices) and spec.action
    item: Record = dict(
        id=uid(),
        number=1000 + len(s["cases"]) + 1,
        kind=kind,
        targets=targets,
        opened=at,
        closed=None,
        status="Approval" if ready else "Escalated",
        events=[],
        attempts=0,
        version=spec.version,
        before=[snapshot(d) for d in devices],
        auto=False,
        changes=compare(devices[0]),
        action=spec.action if ready else None,
    )
    event(item, "Fault detected", f"{spec.title} · {len(devices)} affected", at)
    for d in devices:
        event(item, d["name"], evidence(d, kind), at)
        if ready and not s["policy"]["stop"]:
            passed, detail = probe(d, kind)
            event(item, "Diagnostic probe passed" if passed else "Symptom reproduced", detail, at)
    event(
        item,
        "Proposed recovery" if ready else "Human review required",
        str(spec.action) if ready else spec.guidance,
        at,
    )
    s["cases"].insert(0, item)
    return item


def authorize(s: Record, c: Record, actor: str, at: float, automatic: bool = False) -> None:
    policy = s["policy"]
    spec = CATALOG[c["kind"]]
    require(not policy["stop"] and not s["paused"], "Automation suspended")
    require(s["demo"] and policy["level"] >= 2, "Policy prevents changes")
    require(
        c["status"] == "Approval" and c["action"] and c["version"] == spec.version,
        "No eligible action",
    )
    if automatic:
        require(
            policy["level"] >= 3
            and spec.risk == "Low"
            and not c["attempts"]
            and s["approved"].get(c["kind"], {}).get("version") == spec.version,
            "Review required",
        )
    for x in c["targets"]:
        d = s["devices"][x]
        require(
            d["online"]
            and d["sim"]
            and not held(d)
            and c["kind"] in faults(d)
            and len(current(s, x)) == 1,
            "Target is offline, changed or on hold",
        )
    c.update(status="Queued", deadline=at + 30, auto=automatic, level=policy["level"])
    event(
        c,
        "Policy authorized" if automatic else "Approved by " + actor,
        f"{c['action']} · v{c['version']} · level {policy['level']}",
        at,
    )


def execute(s: Record, c: Record, now: float) -> None:
    """No I/O inside this boundary. Atomic rollback covers interruption of any step."""
    require(c["status"] == "Queued", "Stale approval")
    spec = CATALOG[c["kind"]]
    action = spec.alternative if c["attempts"] else spec.action
    devices = [s["devices"][x] for x in c["targets"]]
    allowed = (
        s["demo"]
        and not s["paused"]
        and not s["policy"]["stop"]
        and s["policy"]["level"] == c["level"]
        and c["level"] >= 2
        and now <= c["deadline"]
        and action
        and c["action"] == action
        and c["version"] == spec.version
        and (
            not c["auto"]
            or (
                c["level"] >= 3
                and spec.risk == "Low"
                and s["approved"].get(c["kind"], {}).get("version") == spec.version
            )
        )
    )
    if not allowed or not all(
        d["sim"]
        and d["online"]
        and not held(d)
        and c["kind"] in faults(d)
        and len(current(s, d["id"])) == 1
        for d in devices
    ):
        c.update(status="Approval", auto=False)
        event(
            c,
            "Authorization expired",
            "Review policy, connectivity and current evidence before retrying.",
            now,
        )
        return
    assert action
    saved = deepcopy(devices)
    c["attempts"] += 1
    event(c, "Executed in sandbox", str(action), now)
    # Level 4 must verify the first device before touching the rest.
    passed = True
    for i, d in enumerate(devices):
        if c["level"] == 4 and i == 0:
            event(c, "First device gate", d["name"], now)
        corrective(action, d)
        ok, detail = probe(d, c["kind"])
        if ok and c["kind"] == "workflow":
            from .readiness import DEFAULT, evaluate

            results = evaluate(d, DEFAULT)
            ok = all(r["state"] == "Passed" for r in results)
            detail = " · ".join(r["name"] + " " + r["state"].lower() for r in results)
        passed = ok and c["kind"] not in faults(d)
        event(
            c,
            "Verification passed" if passed else "Verification failed",
            f"{d['name']} · {detail}",
            now,
        )
        if not passed:
            break
    if not passed:
        for prev in saved:
            s["devices"][prev["id"]] = prev
        event(c, "Rolled back", "Restored pre-action virtual device state.", now)
        if c["attempts"] == 1 and spec.alternative:
            c.update(status="Approval", action=spec.alternative)
            event(c, "Alternative needs approval", spec.alternative, now)
        else:
            c.update(status="Escalated", action=None)
            event(c, "Attempt limit reached", "Request technician review.", now)
        return
    c.update(status="Verified", closed=now, after=[snapshot(d) for d in devices])
    for d in devices:
        sample(d, now)
        d["changes"].insert(0, dict(at=now, text=str(action)))
        if not faults(d):
            d["healthy"] = now
    event(c, "Recovery verified", spec.verify, now)


def inject(
    s: Record, scenario: str, at: float, target: str = "", *, historical: bool = False
) -> Record:
    require(s["demo"] and not s["paused"] and scenario in SCENARIOS, "Scenario unavailable")
    k = "print" if scenario == "retry" else scenario
    size = 6 if k == "dns" else 1
    available = [
        d
        for d in s["devices"].values()
        if d["sim"] and d["online"] and not current(s, d["id"]) and not faults(d)
    ]
    available.sort(
        key=lambda d: (
            d["id"] != target,
            d["group"] != "Pilot" if k == "update" else False,
            d["department"] != "Dispatch",
        )
    )
    require(
        len(available) >= size and (not target or available[0]["id"] == target),
        "Select an online, healthy device",
    )
    targets = []
    for d in available[:size]:
        targets.append(d["id"])
        match k:
            case "print":
                d.update(spooler=False, queue=scenario != "retry")
            case "dns":
                d.update(resolver="Unapproved")
            case "workflow":
                d.update(scanner=False)
            case "app":
                d.update(responding=False, ram=94, cpu=96)
            case "update":
                d.update(driver="5.4.1", startup=round(d["startup"] * 2.3), compatible=False)
            case "storage":
                d.update(disk="Warning", media=8)
            case "hardware":
                d.update(whea=4, memory_test="Failed")
        sample(d, at)
        d["changes"].insert(0, dict(at=at, text=evidence(d, k)))
    c = detect(s, targets, k, at)
    if (
        not historical
        and s["policy"]["level"] >= 3
        and not s["policy"]["stop"]
        and c["action"]
        and s["approved"].get(k, {}).get("version") == CATALOG[k].version
        and CATALOG[k].risk == "Low"
    ):
        authorize(s, c, "Policy", at, True)
    return c


def seed(demo: bool, org: str) -> Record:
    now = time.time()
    s: Record = dict(
        demo=demo,
        org=org,
        paused=False,
        revision=0,
        devices={},
        cases=[],
        runs=[],
        schedules=[],
        approved={},
        policy=dict(level=2 if demo else 1, stop=False, rate=60, minutes=25),
        identity={},
        invites={},
    )
    if not demo:
        return s
    rng = random.Random(312)
    for i in range(96):
        site, prefix = [
            ("Montréal", "MTL"),
            ("Toronto", "TOR"),
            ("New York", "NYC"),
            ("Vancouver", "VAN"),
        ][i % 4]
        dep = ["Dispatch", "Operations", "Finance", "Support", "Engineering", "Sales"][i // 4 % 6]
        laptop = i % 3 != 0
        name = f"{prefix}-{'LT' if laptop else 'WS'}-{i + 1:03d}"
        d: Record = dict(
            id=name,
            name=name,
            location=site,
            department=dep,
            group="Pilot" if i < 12 else "Standard",
            sim=True,
            online=True,
            kind="Laptop" if laptop else "Workstation",
            model="ThinkPad T14" if laptop else "OptiPlex 7010",
            os="Windows 11 Pro · 24H2",
            processor="Ryzen 7 PRO 7840U" if laptop else "Core i7-13700",
            memory=16 if laptop else 32,
            peripherals=["USB scanner", "Label printer", "Headset"],
            apps=["Dispatch 8.3", "Teams", "Edge"],
            free=rng.randrange(20, 82),
            disk="Healthy",
            media=0,
            whea=0,
            battery_health=rng.randrange(76, 100) if laptop else None,
            spooler=True,
            queue=True,
            driver="5.4.0",
            scanner=True,
            compatible=True,
            resolver="Warehouse",
            responding=True,
            startup=rng.randrange(620, 990),
            history=[],
            changes=[],
            cpu=23,
            ram=45,
            healthy=now - 86400,
            last=now,
        )
        d["baseline"] = {**snapshot(d), "time": now - 86400 * 7}
        s["devices"][name] = d
    keys = list(s["devices"])
    # Generate prior cases using the same probes as interactive cases.
    s["policy"]["level"] = 3
    s["approved"] = {
        "print": dict(version=1, at=now - 86400 * 7, by="Demo policy", source="fixture")
    }
    s["sampled"] = now
    # Uneven historical demand, with bursts across different departments.
    for i, ago in enumerate(
        [
            1412,
            1348,
            1344,
            1298,
            1210,
            1180,
            1040,
            1032,
            1021,
            988,
            868,
            817,
            772,
            621,
            590,
            454,
            419,
            332,
            205,
            191,
            184,
            145,
            88,
            54,
        ]
    ):
        at = now - ago * 60
        k = ["print", "app", "print", "workflow"][i % 4]
        c = inject(s, k, at, keys[10 + (i * 7) % 78], historical=True)
        delay = rng.randint(1, 12) if k == "print" else rng.randint(120, 1800)
        authorize(s, c, "Demo operator", at + delay, k == "print")
        execute(s, c, at + delay + rng.randint(1, 7))
    s["policy"]["level"] = 2
    for i, d in enumerate(s["devices"].values()):
        for j in range(24):
            d.update(
                cpu=rng.randrange(9, 43),
                ram=rng.randrange(36, 68),
                free=max(15, min(94, d["free"] + rng.choice([-2, -1, 0, 0, 1]))),
            )
            sample(d, now - (24 - j) * 3600)
        d["history"].sort(key=lambda r: r["at"])
        d.update(
            online=i < 94,
            last=now if i < 94 else now - 3600,
            healthy=now - 3000 if i < 94 else now - 3600,
        )
    for k, n, ago in [("update", 2, 2240), ("print", 0, 780), ("storage", 5, 180)]:
        inject(s, k, now - ago, keys[n])
    return s
