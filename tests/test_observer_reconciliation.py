"""Observer telemetry is evidence of a symptom, never a repair receipt."""

import json
import time
from pathlib import Path

import httpx
import pytest

from pulsehunter.operations.api import create_app
from pulsehunter.operations.engine import uid
from pulsehunter.operations.store import Store, save


@pytest.fixture
async def observer(tmp_path):
    keys = {role: uid() for role in ("Administrator", "Operator", "Viewer")}
    app = create_app(tmp_path / "observer.db", demo=False, credentials=keys)
    headers = {role: {"Authorization": "Bearer " + key} for role, key in keys.items()}
    store = app.state.store
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://127.0.0.1",
        headers=headers["Administrator"],
    ) as client:
        invite = await client.post("/api/action", json={"op": "invite", "key": uid()})
        enrollment = await client.post(
            "/api/enroll", json={"name": "Desk", "code": invite.json()["code"]}
        )
        device = enrollment.json()

        async def reading(**fields):
            sample = dict(os="Windows", processor="CPU", memory=16, cpu=5, ram=10, free=50)
            res = await client.post(
                "/api/reading",
                headers={"Authorization": "Bearer " + device["token"]},
                json={**sample, **fields},
            )
            assert res.json() == {"received": True}
            return store.read()["cases"]

        async def ask(question="Is the spooler running?"):
            res = await client.post(
                "/api/ask?stream=true", json={"device": device["id"], "question": question}
            )
            return json.loads(res.text.splitlines()[-1])["result"]

        async def confirm(case, role="Operator", **extras):
            return await client.post(
                "/api/action",
                json={
                    "op": "confirm",
                    "target": case["id"],
                    "option": case.get("clearance", ""),
                    "key": uid(),
                    **extras,
                },
                headers=headers[role],
            )

        try:
            yield reading, ask, confirm, store
        finally:
            store.engine.dispose()


async def test_later_running_sample_cannot_diagnose_stopped_spooler(observer):
    reading, ask, _, _ = observer
    (case,) = await reading(spooler=False)
    initial = await ask()
    assert initial["case"] == case["id"] and "stopped" in initial["message"]
    (cleared,) = await reading(spooler=True)
    answer = await ask()
    assert "stopped" not in answer["message"] and "running" in answer["message"]
    assert answer["case"] is None and "verification" in answer["message"]
    assert (await ask("What is wrong?"))["case"] is None
    assert cleared["id"] == case["id"] and cleared["status"] == "Awaiting verification"
    assert cleared["closed"] is None and cleared["action"] is None and not cleared["attempts"]
    assert cleared["events"][:-1] == case["events"]
    assert (await reading(spooler=True)) == [cleared]


async def test_human_confirmation_is_explicit_scoped_and_not_a_repair(observer):
    reading, ask, confirm, store = observer
    (active,) = await reading(spooler=False)
    assert (await confirm(active)).status_code == 409
    (cleared,) = await reading(spooler=True)
    assert (await confirm(cleared, "Viewer")).status_code == 403
    key = uid()
    assert (await confirm(cleared, key=key)).is_success
    assert (await confirm(cleared, key=key)).is_success
    assert (await confirm(cleared)).status_code == 409
    state = store.read()
    (closed,) = state["cases"]
    assert closed["status"] == "Resolved" and closed["confirmedBy"] == "Operator"
    assert closed["closed"] and not closed["action"] and not closed["auto"]
    assert state["audit"][0]["ref"] == closed["id"]
    result = await ask()
    assert result["case"] is None and "recovery" not in str(result).lower()
    assert "human" in str(result).lower()
    new, previous = await reading(spooler=False)
    assert previous == closed and new["id"] != previous["id"]
    assert (await ask())["case"] == new["id"]


async def test_missing_signal_recurrence_and_expired_heartbeat_invalidate_confirmation(observer):
    reading, ask, confirm, store = observer
    (first,) = await reading(spooler=False)
    (absent,) = await reading()
    assert absent["status"] == "Unconfirmed" and "healthy" not in next(
        iter(store.read()["devices"].values())
    )
    result = await ask()
    assert result["case"] is None and "stopped" not in result["message"]
    (cleared,) = await reading(spooler=True)
    (resumed,) = await reading(spooler=False)
    assert resumed["id"] == first["id"] and resumed["status"] == "Escalated"
    (fresh,) = await reading(spooler=True)
    assert (await confirm(cleared)).status_code == 409
    with store.transaction() as (db, s):
        s["devices"][fresh["targets"][0]]["last"] = time.time() - 91
        save(db, s)
    assert (await confirm(fresh)).status_code == 409


async def test_independent_signals_need_affirmative_evidence(observer):
    reading, ask, _, _ = observer
    await reading(spooler=False, free=2, disk="Warning", battery_health=31)
    cases = await reading(spooler=True, free=1, disk="Unknown")
    assert {c["kind"]: c["status"] for c in cases} == {
        "print": "Awaiting verification",
        "space": "Escalated",
        "storage": "Unconfirmed",
        "hardware": "Unconfirmed",
    }
    assert (await ask("What is wrong?"))["case"] == next(
        c["id"] for c in cases if c["kind"] == "space"
    )
    cases = await reading(spooler=True, disk="Healthy", battery_health=29)
    storage = next(c for c in cases if c["kind"] == "storage")
    assert "Storage status healthy" in storage["events"][-1]["detail"]
    cases = await reading(spooler=True, disk="Healthy", battery_health=82)
    assert all(c["status"] == "Awaiting verification" for c in cases)


async def test_pressure_clearance_requires_three_low_readings(observer):
    reading, ask, confirm, _ = observer
    for _ in range(3):
        await reading(cpu=97)
    assert (await ask("Why is this computer slow?"))["case"]
    for _ in range(2):
        (pending,) = await reading(cpu=30)
        assert pending["status"] == "Unconfirmed"
        assert (await confirm(pending)).status_code == 409
    (cleared,) = await reading(cpu=31)
    assert cleared["status"] == "Awaiting verification"
    assert (await confirm(cleared, role="Administrator")).is_success


async def test_upgrade_reconciles_legacy_open_incident_without_waiting_for_new_sample(observer):
    reading, _, _, store = observer
    (case,) = await reading(spooler=False)
    with store.transaction() as (db, s):
        s["devices"][case["targets"][0]]["spooler"] = True
        save(db, s)
    reopened = Store(Path(store.engine.url.database), False, "Northstar Logistics")
    try:
        assert reopened.read()["cases"][0]["status"] == "Awaiting verification"
    finally:
        reopened.engine.dispose()
