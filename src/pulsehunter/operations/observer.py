"""Interactive, outbound-only Windows telemetry. No dispatch or remote command parser."""

import argparse
import getpass
import json
import platform
import subprocess
import sys
import time
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field

from .procedures import Record


class Reading(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    os: str = Field(min_length=1, max_length=100)
    processor: str = Field(max_length=160)
    memory: int = Field(ge=1, le=65536)
    cpu: int = Field(ge=0, le=100)
    ram: int = Field(ge=0, le=100)
    free: int = Field(ge=0, le=100)
    spooler: bool | None = None
    disk: Literal["Healthy", "Warning", "Unhealthy", "Unknown"] = "Unknown"
    whea: int | None = Field(default=None, ge=0, le=100)
    battery_health: int | None = Field(default=None, ge=0, le=200)
    apps: list[str] | None = Field(default=None, max_length=100)


# Fixed read-only queries. No agent input is interpolated.
HEALTH = r"""
$ErrorActionPreference='SilentlyContinue'
$disks = @(Get-PhysicalDisk | Select-Object -ExpandProperty HealthStatus)
$state = if ($disks -contains 'Unhealthy') {'Unhealthy'} elseif ($disks -contains 'Warning') {'Warning'} elseif ($disks.Count -and !($disks | Where-Object {$_ -ne 'Healthy'})) {'Healthy'} else {'Unknown'}
$events = @(Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='Microsoft-Windows-WHEA-Logger';StartTime=(Get-Date).AddDays(-1)} -MaxEvents 100)
$full = Get-CimInstance -Namespace root/WMI -ClassName BatteryFullChargedCapacity | Select-Object -First 1
$design = Get-CimInstance -Namespace root/WMI -ClassName BatteryStaticData | Select-Object -First 1
$b = if ($full.FullChargedCapacity -and $design.DesignedCapacity -and $full.InstanceName -eq $design.InstanceName) {[int](100*$full.FullChargedCapacity/$design.DesignedCapacity)}
@{disk=$state;whea=$(if($events.Count){$events.Count});battery_health=$b} | ConvertTo-Json -Compress
"""


def inventory() -> list[str]:
    if sys.platform != "win32":
        raise RuntimeError("Windows required")
    import winreg

    names = set()
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        try:
            with winreg.OpenKey(
                hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"
            ) as key:
                for i in range(min(winreg.QueryInfoKey(key)[0], 500)):
                    try:
                        with winreg.OpenKey(key, winreg.EnumKey(key, i)) as sub:
                            names.add(str(winreg.QueryValueEx(sub, "DisplayName")[0])[:100])
                    except OSError:
                        continue
        except OSError:
            continue
    return sorted(names)[:100]


def read_windows(apps: bool, hardware: bool) -> Reading:
    import psutil

    if sys.platform != "win32":
        raise RuntimeError("Windows required")
    import ctypes

    buffer = ctypes.create_unicode_buffer(1024)
    if not ctypes.windll.kernel32.GetSystemDirectoryW(buffer, len(buffer)):
        raise RuntimeError("System directory unavailable")
    root = Path(buffer.value)
    try:
        spooler = psutil.win_service_get("Spooler").status() == "running"
    except psutil.Error, OSError:
        spooler = None
    extra: Record = {}
    if hardware:
        try:
            result = subprocess.run(
                [
                    str(root / "WindowsPowerShell/v1.0/powershell.exe"),
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    HEALTH,
                ],
                capture_output=True,
                timeout=12,
                check=True,
            )
            extra = json.loads(result.stdout)
        except OSError, subprocess.SubprocessError, ValueError:
            pass
    return Reading(
        os=platform.platform()[:100],
        processor=platform.processor()[:160],
        memory=max(1, round(psutil.virtual_memory().total / 2**30)),
        cpu=round(psutil.cpu_percent(interval=1)),
        ram=round(psutil.virtual_memory().percent),
        free=100 - round(psutil.disk_usage(root.anchor).percent),
        spooler=spooler,
        apps=inventory() if apps else None,
        **extra,
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--server", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--apps", action="store_true")
    parser.add_argument("--hardware", action="store_true")
    args = parser.parse_args()
    addr = urlsplit(args.server)
    if (
        not addr.hostname
        or addr.username
        or addr.query
        or addr.fragment
        or addr.path not in ("", "/")
        or not (
            addr.scheme == "https"
            or (addr.scheme == "http" and addr.hostname in ("127.0.0.1", "localhost"))
        )
    ):
        parser.error("Requires a trusted HTTPS origin or loopback")
    if sys.platform != "win32":
        parser.error("Windows required")
    code = getpass.getpass("One-time enrollment code: ")
    with httpx.Client(base_url=args.server, trust_env=False, timeout=10) as client:
        reply = client.post("/api/enroll", json={"code": code, "name": args.name})
        reply.raise_for_status()
        token = reply.json()["token"]
        print("Observing until Ctrl+C. Session credential is kept in memory only.")
        while True:
            data = read_windows(args.apps, args.hardware)
            try:
                response = client.post(
                    "/api/reading",
                    headers={"Authorization": "Bearer " + token},
                    json=data.model_dump(),
                )
                response.raise_for_status()
            except httpx.TransportError:
                print("Connection lost. Retrying on next sample.")
            time.sleep(30)


if __name__ == "__main__":
    main()
