"""Regression cases for dispatch races, suspension and incident evidence retention."""

import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import httpx
import pytest
from sqlalchemy import select

from pulsehunter.core.time import utc_now
from pulsehunter.models.domain import DeviceStatus, JobStatus
from pulsehunter.models.domain import TestJob as Job
from pulsehunter.operations import readiness
from pulsehunter.operations import store as storage
from pulsehunter.operations.api import Command, command, create_app
from pulsehunter.operations.engine import uid
from pulsehunter.services.device_client import TransientDeviceError


@pytest.fixture
def store(tmp_path):
    instance = storage.Store(tmp_path / "local.db", True, "Example")
    yield instance
    instance.engine.dispose()


def action(store, op, **params):
    return command(store, Command(key=uid(), op=op, **params), "Administrator")


def submit(store, target):
    return action(store, "run", target=target, option="Heartbeat", steps=["online"])["run"]


def test_submission_between_tick_and_dispatch_sees_its_own_failure(store, monkeypatch):
    submit(store, "MTL-WS-001")
    dispatch = storage.dispatch

    def interleave(*args, **kwargs):
        # The workspace transaction has committed but jobs have not yet been collected.
        action(store, "scenario", target="TOR-LT-002", option="workflow")
        dispatch(*args, **kwargs)

    monkeypatch.setattr(storage, "dispatch", interleave)
    store.tick()
    monkeypatch.setattr(storage, "dispatch", dispatch)
    store.tick()
    state = store.read()
    report = state["runs"][0]
    assert report["id"] == state["cases"][0]["run"]
    assert report["status"] == "Failed"
    assert [s["state"] for s in report["results"][0]["steps"]] == [
        "Passed",
        "Passed",
        "Passed",
        "Failed",
        "Skipped",
    ]


@pytest.mark.parametrize("switch", ["stop", "pause"])
def test_suspension_during_first_check_preserves_unclaimed_reservations(store, monkeypatch, switch):
    submit(store, "Pilot")
    evaluate = readiness.evaluate
    checked = []

    def suspend(device, steps):
        checked.append(device["id"])
        if len(checked) == 1:
            action(store, switch, option="on")
        return evaluate(device, steps)

    monkeypatch.setattr(readiness, "evaluate", suspend)
    store.tick()
    store.tick()
    assert len(checked) == 1
    with store.factory() as db:
        jobs = list(db.scalars(select(Job)))
        assert Counter(j.status for j in jobs) == {JobStatus.PASSED: 1, JobStatus.QUEUED: 11}
        assert sum(j.attempts for j in jobs) == 1
        assert all(j.device.status == DeviceStatus.BUSY for j in jobs if not j.attempts)
    action(store, switch, option="off")
    with pytest.raises(ValueError, match="reserved"):
        submit(store, "Pilot")
    # A separate process can resume from SQLite without replaying the finished device.
    replica = storage.Store(Path(store.engine.url.database), True, "Example")
    try:
        replica.tick()
    finally:
        replica.engine.dispose()
    assert len(checked) == len(set(checked)) == 12
    assert store.read()["runs"][0]["status"] == "Passed"
    with store.factory() as db:
        assert all(
            j.attempts == 1 and j.device.status != DeviceStatus.BUSY
            for j in db.scalars(select(Job))
        )


def test_next_claim_rechecks_device_state(store, monkeypatch):
    submit(store, "Pilot")
    evaluate = readiness.evaluate
    other = None

    def disconnect(device, steps):
        nonlocal other
        if other is None:
            other = "MTL-WS-001" if device["id"] != "MTL-WS-001" else "TOR-LT-002"
            action(store, "connect", option="off", target=other)
        return evaluate(device, steps)

    monkeypatch.setattr(readiness, "evaluate", disconnect)
    store.tick()
    report = store.read()["runs"][0]
    assert report["status"] == "Failed"
    failure = next(r for r in report["results"] if r["device"] == other)
    assert failure["steps"][0]["detail"] == "Device offline"


def test_two_workers_cannot_both_evaluate_the_same_job(store, monkeypatch):
    submit(store, "Pilot")
    checked = []
    evaluate = readiness.evaluate
    reconcile = readiness.reconcile_dispatchable_jobs
    both_dispatched = Barrier(2, timeout=10)

    def collect(db, settings):
        jobs = reconcile(db, settings)
        assert len(jobs) == 12
        both_dispatched.wait()
        return jobs

    def record(device, steps):
        checked.append(device["id"])
        return evaluate(device, steps)

    monkeypatch.setattr(readiness, "evaluate", record)
    monkeypatch.setattr(readiness, "reconcile_dispatchable_jobs", collect)
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda _: store.tick(), range(2)))
    assert len(checked) == len(set(checked)) == 12
    assert store.read()["runs"][0]["status"] == "Passed"


def test_paused_retry_does_not_consume_an_attempt(store, monkeypatch):
    run_id = submit(store, "TOR-LT-002")
    evaluate = readiness.evaluate

    def interrupt(*_):
        action(store, "stop", option="on")
        raise TransientDeviceError("Interrupted")

    monkeypatch.setattr(readiness, "evaluate", interrupt)
    store.tick()
    with store.factory.begin() as db:
        job = db.scalars(select(Job)).one()
        assert job.status == JobStatus.RETRYING and job.attempts == 1
        job.next_attempt_at = utc_now()
    monkeypatch.setattr(readiness, "evaluate", evaluate)
    store.tick()
    assert store.report(run_id)["status"] == "Queued"
    action(store, "stop", option="off")
    store.tick()
    assert store.report(run_id)["status"] == "Passed"
    with store.factory() as db:
        assert db.scalars(select(Job)).one().attempts == 2


def test_queued_job_is_retained_until_its_final_result_can_be_archived(store):
    run_id = submit(store, "TOR-LT-002")
    offline_id = submit(store, "NYC-LT-095")
    for _ in range(49):
        submit(store, "NYC-LT-095")
    assert len(store.read()["runs"]) == 51
    assert store.report(run_id)["status"] == "Queued"
    store.tick()
    assert len(store.read()["runs"]) == 50
    assert store.report(run_id)["status"] == "Passed"
    submit(store, "NYC-LT-095")
    assert store.report(offline_id)["status"] == "Failed"


@pytest.mark.parametrize("missing", ["", "run", "critical"])
def test_v1_upgrade_only_recovers_exact_incident_evidence(tmp_path, monkeypatch, missing):
    path = tmp_path / "v1.db"
    with monkeypatch.context() as m:
        m.setattr(storage, "MIGRATIONS", storage.MIGRATIONS[:1])
        original = storage.Store(path, True, "Example")
        try:
            action(original, "scenario", option="workflow")
            original.tick()
            with original.transaction() as (db, s):
                # V1 evicted the report from the workspace but retained the SQL jobs.
                report = s["runs"].pop()
                if missing == "run":
                    s["cases"][0]["run"] = str(uuid.uuid4())
                elif missing == "critical":
                    s["cases"][0]["events"][-1]["detail"] = "Dispatch validation"
                run_id = s["cases"][0]["run"]
                storage.save(db, s)
        finally:
            original.engine.dispose()
    upgraded = storage.Store(path, True, "Example")
    try:
        assert upgraded.report(run_id) == (None if missing else report)
        assert not upgraded.read()["runs"]
    finally:
        upgraded.engine.dispose()


async def test_incident_report_survives_50_newer_reports_and_restart(tmp_path):
    path = tmp_path / "local.db"
    store = storage.Store(path, True, "Northstar Logistics")
    try:
        action(store, "scenario", option="workflow")
        store.tick()
        report = store.read()["runs"][0]
        assert report["status"] == "Failed"
        for _ in range(50):
            submit(store, "NYC-LT-095")  # Offline, no worker required
        state = store.read()
        assert report["id"] == state["cases"][0]["run"]
        assert report not in state["runs"] and len(state["runs"]) == 50
    finally:
        store.engine.dispose()
    app = create_app(path, demo=True)
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1"
        ) as client:
            url = f"/api/runs/{report['id']}"
            response = await client.get(url, headers={"X-Pulse": "console"})
            assert response.status_code == 200 and response.json() == report
            assert (await client.get(url)).status_code == 403
            client.headers["x-pulse"] = "console"
            assert (await client.get(f"/api/runs/{uid()}")).status_code == 404
            action(app.state.store, "reset", option="confirm")
            assert (await client.get(url)).status_code == 404
    finally:
        app.state.store.engine.dispose()
