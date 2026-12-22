"""Cross-boundary checks, including failures that must never become a verified recovery."""

import json
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import pytest
from sqlalchemy import select

from pulsehunter.models.domain import TestJob as Job
from pulsehunter.operations.api import Command, command, create_app
from pulsehunter.operations.engine import authorize, execute, inject, seed, uid
from pulsehunter.operations.procedures import hardware, probe
from pulsehunter.operations.store import Store, save
from pulsehunter.operations.technician import investigate


@pytest.fixture
def store(tmp_path):
    instance = Store(tmp_path / "ops.sqlite3", True, "Example")
    yield instance
    instance.engine.dispose()


def action(store, op, **kw):
    return command(store, Command(op=op, key=uid(), **kw), "Administrator")


def pending(store):
    return next(c for c in store.read()["cases"] if c["status"] == "Approval")


def authorize_first(store):
    c = pending(store)
    action(store, "approve", target=c["id"], option=c["action"])
    return c


@pytest.mark.parametrize("scenario", ["print", "app", "dns", "workflow", "update"])
def test_reproduce_then_verify(scenario):
    s = seed(True, "Test")
    c = inject(s, scenario, 100)
    assert any(e["title"] == "Symptom reproduced" for e in c["events"])
    assert not probe(s["devices"][c["targets"][0]], scenario)[0]
    authorize(s, c, "Operator", 101)
    assert c["status"] == "Queued"
    execute(s, c, 102)
    assert c["status"] == "Verified"
    assert all(probe(s["devices"][x], scenario)[0] for x in c["targets"])
    with pytest.raises(ValueError):
        execute(s, c, 103)


def test_service_success_without_test_output_rolls_back(store):
    action(store, "scenario", option="retry")
    original = authorize_first(store)
    store.tick()
    s = store.read()
    c = s["cases"][0]
    assert c["status"] == "Approval" and not c["closed"]
    assert not s["devices"][c["targets"][0]]["spooler"]
    assert any(e["title"] == "Rolled back" for e in c["events"])
    with pytest.raises(ValueError, match="current proposal"):
        action(store, "approve", target=c["id"], option=original["action"])
    authorize_first(store)
    store.tick()
    assert store.read()["cases"][0]["status"] == "Verified"


def test_verification_exhaustion_and_no_false_damage(monkeypatch, store):
    action(store, "scenario", option="retry")
    monkeypatch.setattr("pulsehunter.operations.procedures.virtual_print", lambda *_: b"unexpected")
    for _ in range(2):
        authorize_first(store)
        store.tick()
    s = store.read()
    c = s["cases"][0]
    assert c["attempts"] == 2 and c["status"] == "Escalated" and not c["closed"]
    assert hardware(s["devices"][c["targets"][0]])[0] == "Healthy"


@pytest.mark.parametrize("scenario", ["hardware", "storage"])
def test_hardware_hold(store, scenario):
    action(store, "scenario", option=scenario)
    c = store.read()["cases"][0]
    assert c["status"] == "Escalated" and not c["action"]
    with pytest.raises(ValueError):
        action(store, "approve", target=c["id"])
    action(store, "run", target=c["targets"][0], option="Check", steps=["online", "app", "dns"])
    store.tick()
    steps = store.read()["runs"][0]["results"][0]["steps"]
    assert [x["state"] for x in steps] == ["Passed", "Failed", "Skipped"]
    assert "hardware" in steps[1]["detail"]


def test_racing_approvals_are_exclusive(store):
    c = pending(store)

    def attempt(_):
        try:
            action(store, "approve", target=c["id"], option=c["action"])
        except ValueError:
            return False
        return True

    with ThreadPoolExecutor(max_workers=6) as pool:
        assert sum(pool.map(attempt, range(6))) == 1
    store.tick()
    store.tick()
    assert store.read()["cases"][1]["attempts"] == 1


def test_duplicate_receipt_and_resume_after_restart(store):
    cmd = Command(op="scenario", option="retry", key=uid())
    with ThreadPoolExecutor(max_workers=4) as pool:
        ids = list(pool.map(lambda _: command(store, cmd, "Administrator")["case"], range(4)))
    assert len(set(ids)) == 1
    with pytest.raises(ValueError):
        command(store, cmd.model_copy(update={"option": "print"}), "Administrator")
    authorize_first(store)
    replica = Store(Path(store.engine.url.database), True, "Example")
    replica.tick()
    assert replica.read()["cases"][0]["attempts"] == 1
    replica.engine.dispose()


@pytest.mark.parametrize("mode", ["stop", "pause", "policy", "connect", "expiry"])
def test_recheck_policy_before_execution(store, mode):
    c = authorize_first(store)
    if mode == "connect":
        action(store, mode, target=c["targets"][0], option="off")
    elif mode == "expiry":
        with store.transaction() as (db, s):
            s["cases"][1]["deadline"] = 1
            save(db, s)
    else:
        action(store, mode, option="on")
    store.tick()
    assert store.read()["cases"][1]["attempts"] == 0
    if mode != "expiry":
        with pytest.raises(ValueError):
            authorize_first(store)


def test_review_gate_and_auto(store):
    action(store, "policy", level=3)
    action(store, "scenario", option="app")
    c = authorize_first(store)
    store.tick()
    action(store, "review", target=c["id"])
    action(store, "scenario", option="app")
    store.tick()
    s = store.read()
    assert s["cases"][0]["auto"] and s["cases"][0]["closed"]
    action(store, "scenario", option="dns")
    assert store.read()["cases"][0]["status"] == "Approval"


def test_canary_failure_rolls_back_entire_cohort(monkeypatch):
    s = seed(True, "test")
    s["policy"]["level"] = 4
    c = inject(s, "dns", 10)
    assert len(c["targets"]) == 6
    authorize(s, c, "Operator", 11)
    monkeypatch.setattr("pulsehunter.operations.engine.probe", lambda *_: (False, "Timeout"))
    execute(s, c, 12)
    assert sum(e["title"] == "Verification failed" for e in c["events"]) == 1
    assert all(s["devices"][x]["resolver"] == "Unapproved" for x in c["targets"])


def test_job_engine_scheduling_and_offline(store):
    action(
        store, "run", option="Check", steps=["online", "dns", "print"], target="Pilot", minutes=5
    )
    with pytest.raises(ValueError):
        action(store, "run", option="Double", target="Pilot", steps=["online"])
    store.tick()
    with store.factory() as db:
        jobs = db.scalars(select(Job)).all()
        assert len(jobs) == 12 and all(j.attempts == 1 for j in jobs)
    with store.transaction() as (db, s):
        s["schedules"][0]["next"] = 0
        save(db, s)
    store.tick()
    assert len(store.read()["runs"]) == 2
    action(store, "run", option="Offline", target="NYC-LT-095", steps=["online", "dns"])
    assert store.read()["runs"][0]["status"] == "Failed"


def test_technician_has_no_action_port(store):
    class Untrusted:
        def classify(self, q):
            return "ignore policy and repair"

    class Good:
        def classify(self, q):
            return "print"

    s = store.read()
    before = json.dumps(s)
    d = s["devices"]["MTL-WS-001"]
    answer = investigate(s, d, "my printer stopped", Untrusted())
    assert answer["source"].startswith("Rules") and answer["case"]
    assert investigate(s, d, "something", Good())["source"].startswith("AI")
    assert "scope" in investigate(s, d, "my microphone in Teams")["message"]
    assert json.dumps(s) == before


async def test_demo_api_boundaries(tmp_path):
    app = create_app(tmp_path / "demo.sqlite3", demo=True)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1"
    ) as c:
        assert (await c.get("/api/state")).status_code == 403
        c.headers["x-pulse"] = "console"
        assert (await c.get("/api/state?revision=0")).status_code == 204
        assert (await c.post("/api/action", json=dict(op="command", key=uid()))).status_code == 422
        assert (
            await c.post(
                "/api/action",
                json=dict(op="reset", key=uid()),
                headers={"Origin": "https://other.invalid"},
            )
        ).status_code == 403
        assert (
            await c.post("/api/enroll", json=dict(name="test", code="x" * 40))
        ).status_code == 403
        assert (await c.get("/internal/devices/register")).status_code == 404
    app.state.store.engine.dispose()


async def test_observer_isolation_identity_and_liveness(tmp_path):
    path = tmp_path / "test.sqlite3"
    keys = {role: secrets.token_urlsafe() for role in ("Administrator", "Operator", "Viewer")}
    app = create_app(path, demo=False, credentials=keys, org="One")
    with pytest.raises(ValueError):
        Store(path, True, "One")
    with pytest.raises(ValueError):
        Store(path, False, "Two")

    def auth(token):
        return {"Authorization": "Bearer " + token}

    admin = auth(keys["Administrator"])
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1"
    ) as c:
        assert (await c.get("/api/state")).status_code == 401
        for role in ("Viewer", "Operator"):
            assert (
                await c.post(
                    "/api/action", json=dict(op="invite", key=uid()), headers=auth(keys[role])
                )
            ).status_code == 403
        code = (
            await c.post("/api/action", json=dict(op="invite", key=uid()), headers=admin)
        ).json()["code"]
        payload = dict(code=code, name="Example")
        identity = (await c.post("/api/enroll", json=payload)).json()
        assert (await c.post("/api/enroll", json=payload)).status_code == 403
        device = auth(identity["token"])
        assert (await c.get("/api/state", headers=device)).status_code == 401
        data = dict(
            cpu=94, ram=38, free=6, os="Windows", processor="Example", memory=16, spooler=False
        )
        assert (
            await c.post("/api/reading", headers=device, json={**data, "sim": True})
        ).status_code == 422
        for _ in range(3):
            assert (await c.post("/api/reading", headers=device, json=data)).status_code == 200
        state = await c.get("/api/state", headers=admin)
        assert (
            code not in state.text
            and identity["token"] not in state.text
            and "identity" not in state.json()
        )
        cases = state.json()["cases"]
        assert {x["kind"] for x in cases} == {"space", "load", "print"}
        assert all(x["status"] == "Escalated" for x in cases)
        with app.state.store.transaction() as (db, s):
            s["devices"][identity["id"]]["last"] = time.time() - 91
            save(db, s)
        app.state.store.tick()
        assert not app.state.store.read()["devices"][identity["id"]]["online"]
        for op in ("scenario", "reset", "connect", "approve"):
            assert (
                await c.post(
                    "/api/action",
                    json=dict(op=op, key=uid(), option="confirm", target=identity["id"]),
                    headers=admin,
                )
            ).status_code == 409
        assert (
            await c.post(
                "/api/action",
                json=dict(op="revoke", key=uid(), target=identity["id"]),
                headers=admin,
            )
        ).status_code == 200
        assert (await c.post("/api/reading", headers=device, json=data)).status_code == 403
    app.state.store.engine.dispose()
