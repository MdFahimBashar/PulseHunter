"""Compare test builds on isolated copies. This module has no installation interface."""

from .engine import require
from .procedures import Record, faults, probe


def validate_candidate(s: Record, scope: str, candidate: str, at: float) -> Record:
    require(s["demo"] and not s["paused"] and not s["policy"]["stop"], "Simulation unavailable")
    require(
        scope in ("Pilot", "Standard") and candidate in ("5.4.1", "5.4.2"), "Unsupported test build"
    )
    devices = [d for d in s["devices"].values() if d["group"] == scope]
    require(devices and all(d["sim"] for d in devices), "Select a populated virtual group")
    results = []
    for d in devices:
        base = d["baseline"].get("startup", 0)
        compatible = candidate == "5.4.2" or d["kind"] == "Workstation"
        after = round(base * (1.04 if compatible else 2.3))
        permitted = d["online"] and not faults(d) and base > 0
        passed = False
        if permitted:
            copy = {**d, "driver": candidate, "compatible": compatible, "startup": after}
            passed, reason = probe(copy, "update")
        else:
            reason = "Skipped · offline, missing baseline or unresolved fault"
        results.append(
            dict(
                device=d["id"],
                baseline=base,
                after=after if permitted else 0,
                passed=passed,
                reason=reason,
            )
        )
    decision = "Proceed" if all(r["passed"] for r in results) else "Hold"
    return dict(at=at, candidate=candidate, decision=decision, results=results)
