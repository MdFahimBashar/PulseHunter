"""Reviewed catalog. Only in-process virtual fixtures implement the action port."""

from dataclasses import asdict, dataclass
from enum import StrEnum
from secrets import token_hex
from statistics import median
from typing import Any

type Record = dict[str, Any]


class Action(StrEnum):
    START = "Start virtual spooler"
    REBIND = "Reconnect virtual queue"
    REOPEN = "Reopen sandbox app"
    RESTORE = "Restore resolver profile"
    DRIVER = "Restore baseline driver"
    PAIR = "Reconnect virtual scanner"


@dataclass(frozen=True)
class Procedure:
    title: str
    component: str
    evidence: str
    action: Action | None
    verify: str
    guidance: str
    risk: str = "Low"
    alternative: Action | None = None
    version: int = 1

    def public(self) -> Record:
        return {
            **asdict(self),
            "scope": "Windows · virtual repairs only",
            "permissions": "Operator approval or eligible policy"
            if self.action
            else "Human investigation only",
            "prerequisites": "Online, current fault, no hardware hold, exclusive incident"
            if self.action
            else "Read-only evidence",
            "rollback": "Restore pre-action fixture on failed verification"
            if self.action
            else "No change",
            "limit": 2 if self.alternative else 1,
        }


CATALOG = {
    "print": Procedure(
        "Print service stopped",
        "Print spooler",
        "Spooler status and queue handshake",
        Action.START,
        "Round-trip a unique test label through the virtual queue.",
        "Check the printer connection and clear the service fault without deleting jobs.",
        alternative=Action.REBIND,
    ),
    "app": Procedure(
        "Dispatch app unresponsive",
        "Dispatch",
        "Application heartbeat and memory pressure",
        Action.REOPEN,
        "Submit a new inventory lookup and match its response.",
        "Save open work before restarting the application.",
    ),
    "dns": Procedure(
        "Shared DNS configuration drift",
        "Resolver",
        "Current profile against the last healthy profile",
        Action.RESTORE,
        "Resolve the warehouse alias and check its expected destination.",
        "Confirm the approved profile with the network owner.",
        "Moderate",
    ),
    "update": Procedure(
        "Driver compatibility regression",
        "Label driver",
        "Driver build, launch time and test label output",
        Action.DRIVER,
        "Render a known test label and check startup against baseline.",
        "Hold rollout until the affected pilot passes validation.",
        "Moderate",
    ),
    "workflow": Procedure(
        "Inventory check blocked",
        "Barcode scanner",
        "Scanner connection and scan response",
        Action.PAIR,
        "Read back a known SKU in the test inventory.",
        "Check the scanner cable and repeat the inventory check.",
    ),
    "storage": Procedure(
        "Storage health warning",
        "System drive",
        "Storage health status or media warnings",
        None,
        "Require a new healthy assessment and a technician review.",
        "Protect data first. Verify a recent backup with IT and arrange a storage assessment. Avoid writes, scans and stress tests.",
        "Critical",
    ),
    "hardware": Procedure(
        "Hardware inspection required",
        "Hardware",
        "Hardware events, memory results or battery health",
        None,
        "Require independent hardware diagnostics and expert review.",
        "Stop testing. Have a technician inspect the affected component and review hardware logs. A software failure alone cannot confirm damage.",
        "High",
    ),
    "space": Procedure(
        "Low free space",
        "System drive",
        "Volume free space below 10%",
        None,
        "Recheck free space in a new sample.",
        "Review capacity with IT. No files will be deleted.",
        "Moderate",
    ),
    "load": Procedure(
        "Sustained resource pressure",
        "Performance",
        "Three consecutive CPU or memory samples at or above 90%",
        None,
        "Collect three fresh samples after review.",
        "Check workload changes and resource use before closing any apps.",
        "Moderate",
    ),
}
SCENARIOS = {
    "print": ("Print service outage", "Stop the spooler on a dispatch station."),
    "app": ("Frozen application", "Interrupt a Dispatch inventory lookup."),
    "update": ("Driver regression", "Introduce a slower, incompatible label driver."),
    "dns": ("Shared resolver drift", "Change the same DNS profile on six devices."),
    "storage": ("Storage at risk", "Raise media warnings and suspend active tests."),
    "workflow": ("Online, unable to ship", "Disconnect a scanner while its host stays online."),
    "retry": ("Failed first repair", "Stop a spooler and break the queue connection."),
    "hardware": (
        "Hardware inspection",
        "Report recurring hardware events and a failed memory check.",
    ),
}


def storage_warning(d: Record) -> bool:
    return d.get("disk") in ("Warning", "Unhealthy") or bool(d.get("media"))


def hardware(d: Record) -> tuple[str, str]:
    if storage_warning(d):
        media = f" · {d['media']} media warnings reported" if "media" in d else ""
        return (
            "Suspected hardware failure",
            f"Storage status {d.get('disk')}{media}. Data protection hold.",
        )
    signals = hardware_signals(d)
    if "memory_test" in signals:
        return (
            "Physical inspection required",
            f"Memory diagnostic failed · {d.get('whea', 0)} hardware events. Component fault unconfirmed.",
        )
    if "whea" in signals:
        return (
            "Physical inspection required",
            f"{d['whea']} recent hardware events. Review event details with IT.",
        )
    if "battery_health" in signals:
        return "Degraded", f"Full charge capacity is {d['battery_health']}% of design capacity."
    if d.get("disk") == "Healthy":
        return "Healthy", "Storage reports healthy. Other components may have incomplete coverage."
    return "Inconclusive", "Insufficient hardware telemetry. No physical conclusion."


def hardware_signals(d: Record) -> list[str]:
    """Review every contributing signal, even when a storage hold takes priority."""
    signals = []
    if d.get("memory_test") == "Failed":
        signals.append("memory_test")
    if (d.get("whea") or 0) >= 2:
        signals.append("whea")
    if d.get("battery_health") is not None and d["battery_health"] < 70:
        signals.append("battery_health")
    return signals


def faults(d: Record) -> list[str]:
    flags = []
    if storage_warning(d):
        flags.append("storage")
    if hardware_signals(d):
        flags.append("hardware")
    if d.get("spooler") is False or d.get("queue") is False:
        flags.append("print")
    if d.get("responding") is False:
        flags.append("app")
    if d.get("scanner") is False:
        flags.append("workflow")
    if d.get("resolver") == "Unapproved":
        flags.append("dns")
    if d.get("driver") == "5.4.1" and not d.get("compatible"):
        flags.append("update")
    if d.get("free", 100) < 10:
        flags.append("space")
    h = d["history"][-3:]
    if len(h) == 3 and all(max(i["cpu"], i["ram"]) >= 90 for i in h):
        flags.append("load")
    return flags


def held(d: Record) -> bool:
    return any(k in faults(d) for k in ("hardware", "storage"))


def anomaly(d: Record) -> str:
    values = [x["cpu"] for x in d["history"]]
    if len(values) < 9:
        return "Collecting CPU baseline · 9 samples required"
    base = values[:-1]
    center = median(base)
    mad = median(abs(i - center) for i in base)
    state = "Elevated" if values[-1] > center + max(10, 3 * 1.4826 * mad) else "Within range"
    return f"{state} · CPU {values[-1]}% vs median {center:g}% · MAD {mad:g} pp · {len(base)} prior samples"


def evidence(d: Record, k: str) -> str:
    match k:
        case "print":
            service = describe("spooler", d.get("spooler")).lower()
            return f"Spooler {service}" + (
                f" · queue {'connected' if d['queue'] else 'unreachable'}" if "queue" in d else ""
            )
        case "workflow":
            return f"Scanner {'connected' if d['scanner'] else 'absent'} · host online"
        case "dns":
            return f"Resolver {d['resolver']} · expected {d['baseline']['resolver']}"
        case "app":
            return f"Dispatch {'responding' if d['responding'] else 'unresponsive'} · memory {d['ram']}%"
        case "update":
            return f"Driver {d['driver']} · startup {d['startup']} ms · label {'passed' if d['compatible'] else 'failed'}"
        case "space":
            return f"System volume {d['free']}% free"
        case "load":
            return f"CPU {d['cpu']}% · memory {d['ram']}%"
        case "storage" if d.get("disk") == "Healthy" and not d.get("media"):
            return "Storage status healthy"
        case "hardware" if not d["sim"]:
            parts = []
            if d.get("whea") is not None:
                parts.append(f"{d['whea']} recent hardware events")
            if d.get("battery_health") is not None:
                parts.append(f"Battery capacity {d['battery_health']}% of design")
            return " · ".join(parts) or "Hardware signals unavailable"
        case _:
            return hardware(d)[1]


def corrective(action: Action, d: Record) -> None:
    if not d["sim"] or held(d) or not d["online"]:
        raise ValueError("Unsafe target")
    match action:
        case Action.START:
            d["spooler"] = True
        case Action.REBIND:
            d.update(queue=True, spooler=True)
        case Action.REOPEN:
            d.update(responding=True, ram=d["baseline"]["ram"], cpu=d["baseline"]["cpu"])
        case Action.PAIR:
            d["scanner"] = True
        case Action.RESTORE:
            d["resolver"] = d["baseline"]["resolver"]
        case Action.DRIVER:
            for key in ("driver", "startup", "compatible"):
                d[key] = d["baseline"][key]
        case _:
            raise ValueError("Unknown procedure")


def virtual_print(d: Record, label: str) -> bytes | None:
    """Virtual spooler consumes and renders one disposable, in-memory label."""
    if not d["spooler"] or not d["queue"]:
        return None
    # Render a small binary raster. The probe inspects the returned pixels, independent
    # of service status or action return values. No OS printer or temp file is involved.
    from queue import SimpleQueue

    inbox: SimpleQueue[bytes] = SimpleQueue()
    inbox.put(bytes.fromhex(label))
    payload = inbox.get_nowait()
    rows = [bytes([255]) + payload + bytes([255]) for _ in range(8)]
    if not d["compatible"]:
        rows = [row[::-1] for row in rows[:-1]]
    return b"P4\n56 8\n" + b"".join(rows)


def probe(d: Record, k: str) -> tuple[bool, str]:
    if not d["online"] or held(d):
        return False, "Offline or on hardware hold"
    if not d["sim"]:
        return False, "No active probes on observed computers"
    nonce = token_hex(5)
    match k:
        case "print" | "update":
            receipt = virtual_print(d, nonce)
            header = b"P4\n56 8\n"
            ok = bool(
                receipt
                and receipt.startswith(header)
                and len(receipt) == len(header) + 56
                and all(
                    receipt[i + 1 : i + 6].hex() == nonce
                    for i in range(len(header), len(receipt), 7)
                )
            )
            if k == "update":
                ok = ok and d["startup"] <= 1.25 * d["baseline"]["startup"]
            return ok, f"Label {nonce} · " + (
                "matched all 8 raster rows" if ok else "output missing, invalid or slow"
            )
        case "dns":
            profiles = {"Warehouse": {"stock.internal": "192.0.2.7"}}
            addr = profiles.get(d["resolver"], {}).get("stock.internal")
            return addr == "192.0.2.7", f"stock.internal → {addr or 'no answer'}"
        case "workflow":
            sku = {"PH-107": "Carton"}.get("PH-107" if d["scanner"] else "")
            return sku == "Carton", f"Scan PH-107 · {sku or 'no response'}"
        case "app":
            reply = {"id": nonce, "units": 42} if d["responding"] else {}
            return reply.get("id") == nonce and reply.get(
                "units"
            ) == 42, f"Lookup {nonce} · {reply.get('units', 'timeout')}"
        case _:
            return False, "Manual verification required"


def describe(key: str, value: object) -> str:
    if isinstance(value, bool):
        states = {
            "spooler": ("Stopped", "Running"),
            "queue": ("Disconnected", "Connected"),
            "scanner": ("Absent", "Connected"),
            "responding": ("Unresponsive", "Responding"),
        }
        return states.get(key, ("Off", "On"))[int(value)]
    if isinstance(value, list):
        return ", ".join(map(str, value))
    return str(value) if value is not None else "Unknown"


def compare(d: Record) -> list[str]:
    base = d.get("baseline", {})
    return [
        f"{key.replace('_', ' ').title()} · {describe(key, v)} → {describe(key, d.get(key))}"
        for key, v in base.items()
        if key not in ("cpu", "ram", "startup", "time", "compatible") and d.get(key) != v
    ]


def snapshot(d: Record) -> Record:
    return {
        k: d[k]
        for k in (
            "os",
            "driver",
            "compatible",
            "startup",
            "resolver",
            "scanner",
            "responding",
            "spooler",
            "queue",
            "cpu",
            "ram",
            "disk",
            "apps",
            "peripherals",
        )
        if k in d
    }
