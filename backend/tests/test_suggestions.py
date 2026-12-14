from app.routers.suggestions import _available_labels, _parse_rows, _resolve_card_labels, _valid_rows
from app.config import Settings
from app.services.gemini_keys import GeminiKey, GeminiKeyPool
from tests.conftest import GOOD, SB
from types import SimpleNamespace
import asyncio
import json
import httpx
import app.routers.suggestions as litellm
import respx
from pathlib import Path

CARD_A = "22222222-2222-2222-2222-222222222222"
CARD_B = "33333333-3333-3333-3333-333333333333"


def _set_test_key(api, key: str | None) -> None:
    pool = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    pool.keys = [GeminiKey("test", key)] if key else []
    api.app.state.gemini_keys = pool


def test_direct_gemini_request_preserves_model_prompt_and_parameters():
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["key"] = request.headers["x-goog-api-key"]
        captured["payload"] = json.loads(request.content)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": '{"rows": []}'}]}}]})

    async def scenario():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            return await litellm.acompletion(
                http=http,
                model="gemini/gemini-3.5-flash-lite",
                api_key="test-key",
                messages=[{"role": "system", "content": "keep this prompt"}, {"role": "user", "content": "keep this input"}],
                response_format={"type": "json_object"},
                reasoning_effort="medium",
                max_retries=0,
            )

    response = asyncio.run(scenario())
    assert response.choices[0].message.content == '{"rows": []}'
    assert captured["url"].endswith("/models/gemini-3.5-flash-lite:generateContent")
    assert captured["key"] == "test-key"
    assert captured["payload"] == {
        "systemInstruction": {"parts": [{"text": "keep this prompt"}]},
        "contents": [{"role": "user", "parts": [{"text": "keep this input"}]}],
        "generationConfig": {"responseMimeType": "application/json", "thinkingConfig": {"thinkingLevel": "MEDIUM"}},
    }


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
        ["toi", "invented"],
    ]}
    assert _valid_rows(raw, cards, ["toi", "nuoc"]) == [
        ["toi", "muon", "uong", "nuoc"],
        ["toi", "thay", "co", "nuoc"],
    ]


def test_selected_cards_can_be_reordered_but_not_omitted():
    cards = {key: {} for key in ("toy", "I", "love", "the")}
    assert _valid_rows({"rows": [
        ["I", "love", "the", "toy"],
        ["I", "love", "the"],
    ]}, cards, ["toy", "I"]) == [["I", "love", "the", "toy"]]
    assert _valid_rows({"rows": [
        ["the", "love"],
        ["I", "love", "toy"],
        ["I", "I", "love", "toy"],
    ]}, cards, ["toy", "I", "I"]) == [["I", "I", "love", "toy"]]


def test_complete_sentence_can_reuse_only_selected_cards():
    cards = {key: {} for key in ("drink", "water")}
    assert _valid_rows({"rows": [["drink", "water"]]}, cards, ["water", "drink"]) == [["drink", "water"]]


def test_malformed_ai_response_cannot_create_cards():
    assert _valid_rows({"rows": "invented word"}, {"real": {}}, []) == []
    assert _valid_rows({"rows": [["other", "real"]]}, {"real": {}}, []) == []


def test_fenced_json_response_is_parsed():
    assert _parse_rows('```json\n{"rows": [["a", "b"]]}\n```') == {"rows": [["a", "b"]]}


def test_ai_labels_map_to_database_ids_and_reject_unknown_labels():
    rows = [{"id": CARD_A, "label_en": "I"}, {"id": CARD_B, "label_en": "water"}]
    assert _resolve_card_labels({"rows": [["i", "water"], ["I", "invented"]]}, rows, [CARD_A]) == {
        "rows": [[CARD_A, CARD_B], [CARD_A, None]],
    }
    assert _valid_rows(_resolve_card_labels({"rows": [["I", "invented"]]}, rows, [CARD_A]),
                       {row["id"]: row for row in rows}, [CARD_A]) == []


def test_all_visible_labels_are_sent_without_duplicate_labels():
    rows = [
        {"id": CARD_A, "label_en": "dog"},
        {"id": CARD_B, "label_en": "head"},
        *({"id": f"{index:08d}-0000-0000-0000-000000000000", "label_en": f"object-{index}"}
          for index in range(200)),
        {"id": "44444444-4444-4444-4444-444444444444", "label_en": "the"},
        {"id": "55555555-5555-5555-5555-555555555555", "label_en": "has"},
        {"id": "66666666-6666-6666-6666-666666666666", "label_en": "DOG"},
    ]
    labels = _available_labels(rows)
    assert len(labels) == 204
    assert labels[:2] == ["dog", "head"]
    assert "object-199" in labels
    assert "DOG" not in labels


def test_all_labels_are_available_when_many_cards_exist():
    rows = [
        {"id": f"{index:08d}-0000-0000-0000-000000000000", "label_en": f"word {index}"}
        for index in range(1000)
    ]
    assert len(_available_labels(rows)) == 1000


def test_catalog_paginates_and_sends_labels_beyond_first_thousand(api, monkeypatch):
    _set_test_key(api, "test-key")
    rows = [
        {"id": f"{index:08d}-0000-0000-0000-000000000000", "label_en": f"word {index}"}
        for index in range(1001)
    ]

    def cards_page(request):
        offset = int(request.url.params["offset"])
        return httpx.Response(200, json=rows[offset:offset + 1000])

    route = api.mock.get(f"{SB}/rest/v1/child_cards").mock(side_effect=cards_page)

    async def fake_completion(**kwargs):
        payload = json.loads(kwargs["messages"][1]["content"])
        assert len(payload["available_labels"]) == 1001
        assert payload["available_labels"][-1] == "word 1000"
        assert payload["selected"] == ["word 1000"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content='{"rows": [["word 0", "word 1000"]], "reason": "Both words are available."}',
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [rows[-1]["id"]]}, headers=GOOD)
    assert result.json()["data"]["status"] == "ok"
    assert len(route.calls) == 2
    assert [card["id"] for card in result.json()["data"]["rows"][0]] == [rows[0]["id"], rows[-1]["id"]]


def test_duplicate_labels_preserve_the_selected_card_ids():
    rows = [
        {"id": CARD_A, "label_en": "dog"},
        {"id": CARD_B, "label_en": "DOG"},
        {"id": "44444444-4444-4444-4444-444444444444", "label_en": "happy"},
    ]
    resolved = _resolve_card_labels({"rows": [["happy", "dog", "dog"]]}, rows, [CARD_B, CARD_A])
    assert resolved == {"rows": [[rows[2]["id"], CARD_B, CARD_A]]}


def test_dog_head_can_form_sentence_using_database_grammar_cards(api, monkeypatch):
    _set_test_key(api, "test-key")
    labels = ("dog", "head", "the", "has", "a")
    ids = [f"{index:08d}-0000-0000-0000-000000000000" for index in range(1, 6)]
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": card_id, "label_en": label, "label_vi": label, "word_type": "object"}
        for card_id, label in zip(ids, labels)
    ])

    async def fake_completion(**kwargs):
        payload = json.loads(kwargs["messages"][1]["content"])
        assert payload["available_labels"] == list(labels)
        assert payload["selected"] == ["dog", "head"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content='{"rows": [["the", "dog", "has", "a", "head"]]}',
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": ids[:2]}, headers=GOOD)
    assert result.status_code == 200
    assert [[card["label_en"] for card in row] for row in result.json()["data"]["rows"]] == [
        ["the", "dog", "has", "a", "head"],
    ]


def test_endpoint_reorders_toy_and_i_into_sentence(api, monkeypatch):
    _set_test_key(api, "test-key")
    labels = ("toy", "I", "the", "love")
    ids = [f"{index:08d}-0000-0000-0000-000000000000" for index in range(1, 5)]
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": card_id, "label_en": label, "label_vi": label}
        for card_id, label in zip(ids, labels)
    ])

    async def fake_completion(**kwargs):
        assert "The selected order may be wrong" in kwargs["messages"][0]["content"]
        payload = json.loads(kwargs["messages"][1]["content"])
        assert payload["available_labels"] == list(labels)
        assert payload["selected"] == ["toy", "I"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content='{"rows": [["I", "love", "the", "toy"]]}',
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": ids[:2]}, headers=GOOD)
    assert result.status_code == 200
    assert [[card["label_en"] for card in row] for row in result.json()["data"]["rows"]] == [
        ["I", "love", "the", "toy"],
    ]


def test_endpoint_returns_only_database_cards_without_key(api, monkeypatch):
    _set_test_key(api, None)
    route = api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I", "word_type": "person"},
        {"id": CARD_B, "owner_id": None, "label_vi": "muốn", "label_en": "want", "word_type": "action"},
    ])
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A], "language": "vi"}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["rows"] == []
    assert result.json()["data"]["status"] == "unavailable"
    assert route.calls.last.request.headers["authorization"] == "Bearer good"


def test_long_selected_sentence_does_not_return_422(api):
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "owner_id": None, "label_vi": "tôi", "label_en": "I"},
    ])
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A] * 13}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["rows"] == []


def test_more_than_six_selected_cards_are_sent_to_gemini_and_returned(api, monkeypatch):
    _set_test_key(api, "test-key")
    ids = [f"{index:08d}-0000-0000-0000-000000000000" for index in range(1, 8)]
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": card_id, "label_en": f"word {index}", "label_vi": f"word {index}"}
        for index, card_id in enumerate(ids, start=1)
    ])

    async def fake_completion(**kwargs):
        payload = json.loads(kwargs["messages"][1]["content"])
        assert payload["selected"] == [f"word {index}" for index in range(1, 8)]
        assert "timeout" not in kwargs
        assert "max_tokens" not in kwargs
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content=json.dumps({"rows": [[f"word {index}" for index in range(1, 8)]]}),
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": ids}, headers=GOOD)
    assert result.status_code == 200
    assert [card["id"] for card in result.json()["data"]["rows"][0]] == ids


def test_no_natural_sentence_has_explicit_status(api, monkeypatch, caplog):
    _set_test_key(api, "test-key")
    ids = [f"{index:08d}-0000-0000-0000-000000000000" for index in range(1, 5)]
    labels = ("walk", "look", "watermelon", "close")
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": card_id, "label_en": label, "label_vi": label}
        for card_id, label in zip(ids, labels)
    ])

    async def fake_completion(**kwargs):
        assert 'Always include a meaningful, non-empty "reason"' in kwargs["messages"][0]["content"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content='{"rows": [], "reason": "These words cannot form a natural sentence with the available cards."}',
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": ids}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["status"] == "no_sentence"
    assert result.json()["data"]["message"] == "These words cannot form a natural sentence with the available cards."
    assert result.json()["data"]["reason"] == result.json()["data"]["message"]
    assert "reason_source=model" in caplog.text
    assert "reason=These words cannot form a natural sentence" in caplog.text


def test_no_sentence_without_model_reason_has_fallback_message(api, monkeypatch, caplog):
    _set_test_key(api, "test-key")
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "label_en": "walk", "label_vi": "walk"},
        {"id": CARD_B, "label_en": "watermelon", "label_vi": "watermelon"},
    ])

    async def fake_completion(**kwargs):
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": []}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A, CARD_B]}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["status"] == "no_sentence"
    assert "did not explain why" in result.json()["data"]["message"]
    assert result.json()["data"]["reason"] == result.json()["data"]["message"]
    assert "reason_source=fallback" in caplog.text


def test_sentence_missing_selected_cards_is_rejected(api, monkeypatch):
    _set_test_key(api, "test-key")
    labels = ("walk", "look", "watermelon", "close", "I", "see", "the")
    ids = [f"{index:08d}-0000-0000-0000-000000000000" for index in range(1, len(labels) + 1)]
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": card_id, "label_en": label, "label_vi": label}
        for card_id, label in zip(ids, labels)
    ])

    async def fake_completion(**kwargs):
        prompt = kwargs["messages"][0]["content"]
        assert "Check each row independently" in prompt
        assert "Do not distribute selected labels across different rows" in prompt
        assert "There is no limit on the number of cards" in prompt
        assert "walk" not in prompt and "toy" not in prompt
        payload = json.loads(kwargs["messages"][1]["content"])
        assert payload["available_labels"] == list(labels)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content=json.dumps({"rows": [["I", "see", "the", "watermelon"]],
                                "reason": "I used watermelon and left out unrelated actions."}),
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": ids[:4]}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["status"] == "no_sentence"
    assert result.json()["data"]["rows"] == []
    assert "did not return a usable sentence" in result.json()["data"]["reason"]


def test_empty_model_response_is_reported_as_unavailable(api, monkeypatch):
    _set_test_key(api, "test-key")
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "label_en": "I", "label_vi": "I"},
    ])

    async def fake_completion(**kwargs):
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=""))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A]}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["status"] == "unavailable"
    assert result.json()["data"]["message"] == "AI returned no response. Please try again."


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
        assert kwargs["reasoning_effort"] == "medium"
        assert "timeout" not in kwargs
        payload = __import__("json").loads(kwargs["messages"][1]["content"])
        assert payload["selected"] == ["I", "water"]
        assert payload["language"] == "en"
        assert payload["available_labels"] == ["I", "water", "drink"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=(
            '{"rows": [["I", "drink", "water"]]}'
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
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [["I", "drink", "water"]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A, CARD_B]}, headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
    assert used == ["first-key", "second-key"]
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert saved["keys"][0]["disabled"] is True
    assert saved["keys"][0]["reason"] == "RateLimitError"
    assert GeminiKeyPool(path).take(set()).id == "key-02"


def test_temporary_gemini_outage_tries_next_shared_key_without_disabling(api, monkeypatch, tmp_path):
    path = tmp_path / "gemini_keys.json"
    path.write_text(json.dumps({"keys": [
        {"id": "key-01", "api_key": "first-key", "disabled": False},
        {"id": "key-02", "api_key": "second-key", "disabled": False},
    ]}), encoding="utf-8")
    api.app.state.gemini_keys = GeminiKeyPool(path)
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_A, "label_en": "I", "label_vi": "tôi"},
        {"id": CARD_B, "label_en": "want", "label_vi": "muốn"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        if kwargs["api_key"] == "first-key":
            raise type("ServiceUnavailableError", (Exception,), {})()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [["I", "want"]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_A]}, headers=GOOD)
    assert response.json()["data"]["status"] == "ok"
    assert used == ["first-key", "first-key", "second-key"]
    assert not api.app.state.gemini_keys.disabled
