"""Independent safeguards for the isolated console."""

import json

import httpx
import pytest

from pulsehunter.operations.api import Command, command, create_app
from pulsehunter.operations.deployment import validate_candidate
from pulsehunter.operations.engine import seed, uid
from pulsehunter.operations.store import Store
from pulsehunter.operations.technician import ChatClassifier, investigate


def test_deployment_holds_on_missing_data_and_can_proceed_on_clean_copy():
    s = seed(True, "test")
    before = json.dumps(s)
    pilot = validate_candidate(s, "Pilot", "5.4.2", 100)
    assert pilot["decision"] == "Hold"
    assert json.dumps(s) == before
    for d in s["devices"].values():
        if d["group"] == "Standard":
            d["online"] = True
    before = json.dumps(s)
    assert validate_candidate(s, "Standard", "5.4.1", 101)["decision"] == "Hold"
    assert validate_candidate(s, "Standard", "5.4.2", 102)["decision"] == "Proceed"
    assert before == json.dumps(s)


def test_workflow_reservation_precedes_automated_repair(tmp_path):
    store = Store(tmp_path / "ops.db", True, "Org")

    def apply(op, **params):
        return command(store, Command(key=uid(), op=op, **params), "Administrator")

    apply("scenario", option="workflow")
    c = store.read()["cases"][0]
    apply("approve", target=c["id"], option=c["action"])
    store.tick()
    s = store.read()
    assert s["runs"][0]["status"] == "Failed" and s["cases"][0]["status"] == "Queued"
    store.tick()
    c = store.read()["cases"][0]
    assert c["status"] == "Verified" and "Print label passed" in c["events"][-2]["detail"]
    store.engine.dispose()


def test_provider_cannot_choose_an_action_or_receive_inventory(monkeypatch):
    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            return {"choices": [{"message": {"content": "Start virtual spooler"}}]}

    def fake_post(self, url, **kwargs):
        assert url == "https://model.invalid/chat"
        assert "MTL-WS-001" not in str(kwargs["json"])
        assert "api-key" not in str(kwargs["json"])
        return Response()

    monkeypatch.setattr(httpx.Client, "post", fake_post)
    s = seed(True, "example")
    original = json.dumps(s)
    result = investigate(
        s,
        s["devices"]["MTL-WS-001"],
        "printer",
        ChatClassifier("https://model.invalid/chat", "api-key", "test"),
    )
    assert result["source"].startswith("Rules") and json.dumps(s) == original


async def test_stream_is_real_observations_and_stop_cancels_queue(tmp_path):
    app = create_app(tmp_path / "ops.db", demo=True)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://127.0.0.1",
        headers={"X-Pulse": "console"},
    ) as client:
        endpoint = "/api/ask?stream=true"
        question = {"question": "My printer isn't working", "device": "MTL-WS-001"}
        res = await client.post(endpoint, json=question)
        docs = list(map(json.loads, res.text.splitlines()))
        answer = docs[-1]["result"]
        assert [d["line"] for d in docs[:-1]] == answer["lines"][:4]
        assert answer["case"] and "spooler" in answer["message"]
        res = await client.post("/api/action", json={"op": "policy", "key": uid(), "level": 0})
        assert res.is_success
        assert (await client.post(endpoint, json=question)).status_code == 409
    app.state.store.engine.dispose()


def test_no_anonymous_observer_mode(tmp_path):
    with pytest.raises(ValueError):
        create_app(tmp_path / "db", demo=False)
    with pytest.raises(ValueError):
        create_app(
            tmp_path / "db", demo=False, credentials={"Administrator": "x" * 40, "Viewer": "x" * 40}
        )
