"""Reproducible single-process console sample. Never connects to external services."""

import asyncio
import json
import statistics
import tempfile
from pathlib import Path
from time import perf_counter
from uuid import uuid4

import httpx

from pulsehunter.operations.api import create_app


async def sample(path: Path) -> None:
    app = create_app(path, demo=True)
    store = app.state.store
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://127.0.0.1",
        headers={"X-Pulse": "console"},
    ) as client:
        results = {}
        for route in ("/api/state", "/api/state?revision=0"):
            series = []
            for i in range(31):
                start = perf_counter()
                res = await client.get(route)
                res.raise_for_status()
                if i:
                    series.append((perf_counter() - start) * 1000)
            results[route] = {
                "samples": len(series),
                "bytes": len(res.content),
                "median_ms": round(statistics.median(series), 2),
                "max_ms": round(max(series), 2),
            }
        start = perf_counter()
        res = await client.post(
            "/api/action",
            json=dict(
                op="run",
                target="Pilot",
                option="Validation",
                steps=["online", "dns", "app", "workflow", "print"],
                key=uuid4().hex,
            ),
        )
        res.raise_for_status()
        store.tick()
        elapsed = perf_counter() - start
        report = store.read()["runs"][0]
        results["pilot"] = {
            "devices": len(report["results"]),
            "blocked": sum(
                any(step["state"] == "Failed" for step in row["steps"]) for row in report["results"]
            ),
            "elapsed_ms": round(elapsed * 1000, 2),
        }
        print(json.dumps(results, indent=2))
    store.engine.dispose()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        asyncio.run(sample(Path(tmp) / "test.sqlite3"))
