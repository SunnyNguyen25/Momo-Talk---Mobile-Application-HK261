from app.routers.suggestions import _parse_rows, _resolve_card_numbers, _valid_rows
from app.config import Settings
from app.services.gemini_keys import GeminiKey, GeminiKeyPool
from tests.conftest import GOOD, SB
from types import SimpleNamespace
import asyncio
import json
import httpx
import litellm
import respx
from pathlib import Path

CARD_A = "22222222-2222-2222-2222-222222222222"
CARD_B = "33333333-3333-3333-3333-333333333333"


def _set_test_key(api, key: str | None) -> None:
    pool = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    pool.keys = [GeminiKey("test", key)] if key else []
    api.app.state.gemini_keys = pool


def test_json_keys_skip_disabled_entries(tmp_path):
    path = tmp_path / "gemini_keys.json"
    path.write_text(json.dumps({"keys": [
        {"id": "old", "api_key": "first", "disabled": True},
        {"id": "active", "api_key": "second", "disabled": False},
    ]}), encoding="utf-8")
    pool = GeminiKeyPool(path)
    assert pool.take(set()).id == "active"
    assert pool.take({"active"}) is None


def test_disabled_key_is_restored_from_supabase(tmp_path):
    path = tmp_path / "gemini_keys.json"
    path.write_text(json.dumps({"keys": [{"id": "first", "api_key": "secret", "disabled": False}]}), encoding="utf-8")
    settings = Settings(_env_file=None, supabase_url=SB, supabase_publishable_key="test",
                        supabase_secret_key="sb_secret_test")

    async def scenario():
        with respx.mock(assert_all_called=True) as mock:
            post = mock.post(f"{SB}/rest/v1/gemini_key_state").respond(201, json={})
            get = mock.get(f"{SB}/rest/v1/gemini_key_state").respond(
                200, json=[{"key_id": "first", "disabled": True}])
            async with httpx.AsyncClient() as http:
                pool = GeminiKeyPool(path)
                await pool.disable("first", "RateLimitError", http, settings)
                assert post.calls.last.request.headers["apikey"] == "sb_secret_test"
                restarted = GeminiKeyPool(path)
                await restarted.sync_disabled(http, settings)
                assert get.calls.last.request.headers["apikey"] == "sb_secret_test"
                assert restarted.take(set()) is None

    asyncio.run(scenario())


def test_ai_returns_complete_sentences_with_selected_cards():
    cards = {key: {} for key in ("toi", "nuoc", "muon", "uong", "thay", "co")}
    raw = {"rows": [
        ["toi", "muon", "uong", "nuoc"],
        ["toi", "thay", "co", "nuoc"],
        ["toi", "nuoc", "invented"],
    ]}
    assert _valid_rows(raw, cards, ["toi", "nuoc"]) == [
        ["toi", "muon", "uong", "nuoc"],
        ["toi", "thay", "co", "nuoc"],
    ]


def test_malformed_ai_response_cannot_create_cards():
    assert _valid_rows({"rows": "invented word"}, {"real": {}}, []) == []
    assert _valid_rows({"rows": [["other", "real"]]}, {"real": {}}, []) == []


def test_fenced_json_response_is_parsed():
    assert _parse_rows('```json\n{"rows": [["a", "b"]]}\n```') == {"rows": [["a", "b"]]}


def test_numbered_ai_cards_are_resolved_and_unknown_numbers_removed():
    assert _resolve_card_numbers({"rows": [[1, "2", 99, True]]}, [CARD_A, CARD_B]) == {"rows": [[CARD_A, CARD_B]]}


def test_endpoint_returns_only_database_cards_without_key(api, monkeypatch):
    _set_test_key(api, None)
    route = api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I", "word_type": "person"},
        {"id": CARD_B, "owner_id": None, "label_vi": "muốn", "label_en": "want", "word_type": "action"},
    ])
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A], "language": "vi"}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["rows"] == []
    assert route.calls.last.request.headers["authorization"] == "Bearer good"


def test_long_selected_sentence_does_not_return_422(api):
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I"},
    ])
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A] * 13}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["rows"] == []


def test_endpoint_returns_full_sentences_from_gemini_ids(api, monkeypatch):
    _set_test_key(api, "test-key")
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I"},
        {"id": CARD_B, "owner_id": None, "label_vi": "nước", "label_en": "water"},
        {"id": "44444444-4444-4444-4444-444444444444", "owner_id": None, "label_vi": "uống", "label_en": "drink"},
    ])

    calls = 0

    async def fake_completion(**kwargs):
        nonlocal calls
        calls += 1
        assert kwargs["api_key"] == "test-key"
        assert "temperature" not in kwargs
        assert kwargs["reasoning_effort"] == "minimal"
        assert "timeout" not in kwargs
        payload = __import__("json").loads(kwargs["messages"][1]["content"])
        assert payload["selected"] == [1, 2]
        assert payload["language"] == "en"
        assert [card["label"] for card in payload["cards"]] == ["I", "water", "drink"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=(
            '{"rows": [[1, 3, 2]]}'
        )))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A, CARD_B], "language": "vi"}, headers=GOOD)
    assert result.status_code == 200
    assert [card["label_en"] for card in result.json()["data"]["rows"][0]] == ["I", "drink", "water"]
    again = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A, CARD_B], "language": "vi"}, headers=GOOD)
    assert again.status_code == 200 and again.json()["data"]["rows"] == result.json()["data"]["rows"]
    assert calls == 1


def test_rate_limit_starts_cooldown_without_repeating_gemini_call(api, monkeypatch):
    _set_test_key(api, "test-key")
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I"},
        {"id": CARD_B, "owner_id": None, "label_vi": "nước", "label_en": "water"},
    ])
    calls = 0

    async def limited(**_):
        nonlocal calls
        calls += 1
        raise type("RateLimitError", (Exception,), {})()

    monkeypatch.setattr(litellm, "acompletion", limited)
    for _ in range(2):
        response = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A]}, headers=GOOD)
        assert response.status_code == 200
        assert response.json()["data"]["status"] == "rate_limited"
    assert calls == 1


def test_rate_limited_json_key_is_disabled_and_next_key_is_used(api, monkeypatch, tmp_path):
    path = tmp_path / "gemini_keys.json"
    path.write_text(json.dumps({"keys": [
        {"id": "key-01", "api_key": "first-key", "disabled": False},
        {"id": "key-02", "api_key": "second-key", "disabled": False},
    ]}), encoding="utf-8")
    api.app.state.gemini_keys = GeminiKeyPool(path)
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I"},
        {"id": CARD_B, "owner_id": None, "label_vi": "nước", "label_en": "water"},
        {"id": "44444444-4444-4444-4444-444444444444", "owner_id": None, "label_vi": "uống", "label_en": "drink"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        if kwargs["api_key"] == "first-key":
            raise type("RateLimitError", (Exception,), {})()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [[1, 3, 2]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A, CARD_B]}, headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
    assert used == ["first-key", "second-key"]
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert saved["keys"][0]["disabled"] is True
    assert saved["keys"][0]["reason"] == "RateLimitError"
    assert GeminiKeyPool(path).take(set()).id == "key-02"
