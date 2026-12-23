"""Read-only observers can report a cleared symptom, never a successful repair."""

from .engine import current, detect, event, require, uid
from .procedures import Record, evidence, faults, hardware_signals, snapshot

HEARTBEAT = 90


def cleared(c: Record, d: Record) -> bool:
    """Absence of an alert is insufficient if the relevant telemetry has disappeared."""
    match c["kind"]:
        case "print":
            return d.get("spooler") is True
        case "storage":
            return d.get("disk") == "Healthy"
        case "hardware":
            # First-draft cases did not retain which hardware signals were involved.
            signals = c.get("signals") or ("whea", "battery_health")
            return not hardware_signals(d) and all(d.get(k) is not None for k in signals)
        case "space":
            return bool(d["free"] >= 10)
        case "load":
            recent = d["history"][-3:]
            return len(recent) == 3 and all(max(r["cpu"], r["ram"]) < 90 for r in recent)
        case _:
            return False


def reconcile(c: Record, d: Record) -> bool:
    """Advance an open observer case once per transition, including on database upgrade."""
    kind = c["kind"]
    if kind in faults(d):
        status = "Escalated"
    elif cleared(c, d):
        status = "Awaiting verification"
    else:
        status = "Unconfirmed"
    changed = False
    if kind == "hardware" and status == "Escalated":
        signals = sorted(set(c.get("signals", [])) | set(hardware_signals(d)))
        if signals != c.get("signals"):
            c["signals"] = signals
            changed = True
    if c["status"] == status:
        return changed
    c["status"] = status
    c.pop("clearance", None)
    at = d["last"]
    if status == "Escalated":
        event(c, "Symptom observed again", evidence(d, kind), at)
    elif status == "Unconfirmed":
        event(c, "Evidence incomplete", "Waiting for conclusive observer readings.", at)
    else:
        # A stale browser must not confirm a different clearance after a recurrence.
        c["clearance"] = uid()
        event(c, "Symptom cleared", evidence(d, kind) + ". Human verification required.", at)
    return True


def observe(s: Record, d: Record) -> None:
    """Reconcile each signal in the same transaction that accepts the reading."""
    ongoing = {c["kind"]: c for c in current(s, d["id"])}
    for kind in faults(d):
        if kind not in ongoing:
            ongoing[kind] = detect(s, [d["id"]], kind, d["last"])
    for c in ongoing.values():
        reconcile(c, d)
    if not ongoing:
        d["healthy"] = d["last"]
        if not d["baseline"]:
            d["baseline"] = {**snapshot(d), "time": d["last"]}


def confirm(s: Record, c: Record, clearance: str, actor: str, now: float) -> None:
    require(
        not s["demo"]
        and c["status"] == "Awaiting verification"
        and clearance
        and c.get("clearance") == clearance,
        "Review the latest observer evidence before confirming resolution",
    )
    d = s["devices"][c["targets"][0]]
    require(
        not d["sim"] and d["online"] and 0 <= now - d["last"] < HEARTBEAT and cleared(c, d),
        "A fresh reading showing the symptom has cleared is required",
    )
    c.pop("clearance")
    c.update(status="Resolved", closed=now, confirmedBy=actor, after=[snapshot(d)])
    event(
        c,
        "Human-confirmed resolution",
        f"{actor} confirmed resolution. No PulseHunter repair.",
        now,
    )
