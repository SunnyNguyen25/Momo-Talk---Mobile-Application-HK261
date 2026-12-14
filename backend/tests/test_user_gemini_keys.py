import json
from pathlib import Path
from types import SimpleNamespace

import httpx
import app.routers.suggestions as litellm
from cryptography.fernet import Fernet

from app.config import get_settings
from app.services.gemini_keys import GeminiKey, GeminiKeyPool
from tests.conftest import GOOD, SB, USER_ID

KEY_1 = "11111111-1111-1111-1111-111111111111"
KEY_2 = "22222222-2222-2222-2222-222222222222"
CARD_1 = "33333333-3333-3333-3333-333333333333"
CARD_2 = "44444444-4444-4444-4444-444444444444"


def _configure(api, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "supabase_secret_key", None)
    cipher_key = Fernet.generate_key().decode()
    monkeypatch.setattr(settings, "gemini_key_encryption_key", cipher_key)
    api.app.state.gemini_keys = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    return Fernet(cipher_key.encode())


def _row(cipher, key_id, value, disabled=False, reason=None):
    return {"id": key_id, "encrypted_key": cipher.encrypt(value.encode()).decode(),
            "disabled": disabled, "reason": reason, "created_at": "2026-12-13T00:00:00Z"}


def test_account_can_add_and_list_multiple_encrypted_keys(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[])
    save = api.mock.post(f"{SB}/rest/v1/user_gemini_keys").respond(201, json=[{"id": KEY_1}])

    added = api.post("/api/v1/me/gemini-keys", json={"api_key": "personal-test-key"}, headers=GOOD)
    assert added.status_code == 200
    assert added.json()["data"] == {"id": KEY_1, "suffix": "-key", "disabled": False, "reason": None}
    assert "personal-test-key" not in added.text
    body = json.loads(save.calls.last.request.content)
    assert body["owner_id"] == USER_ID
    assert cipher.decrypt(body["encrypted_key"].encode()) == b"personal-test-key"
    assert save.calls.last.request.headers["apikey"] == "sb_publishable_test"
    assert save.calls.last.request.headers["authorization"] == "Bearer good"

    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(cipher, KEY_1, "personal-test-key"),
        _row(cipher, KEY_2, "another-key", True, "RateLimitError"),
    ])
    listed = api.get("/api/v1/me/gemini-keys", headers=GOOD)
    assert listed.json()["data"] == {"keys": [
        {"id": KEY_1, "suffix": "-key", "disabled": False, "reason": None},
        {"id": KEY_2, "suffix": "-key", "disabled": True, "reason": "RateLimitError"},
    ], "limit": 10}
    assert "personal-test-key" not in listed.text


def test_duplicate_key_is_rejected_without_saving(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[_row(cipher, KEY_1, "same-secret")])
    save = api.mock.post(f"{SB}/rest/v1/user_gemini_keys").respond(201, json=[{"id": KEY_2}])
    result = api.post("/api/v1/me/gemini-keys", json={"api_key": "same-secret"}, headers=GOOD)
    assert result.status_code == 409
    assert result.json()["error"]["code"] == "GEMINI_KEY_DUPLICATE"
    assert not save.called


def test_key_from_another_encryption_secret_can_be_replaced(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    old_cipher = Fernet(Fernet.generate_key())
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(old_cipher, KEY_1, "old-account-key"),
    ])
    def saved(request):
        body = json.loads(request.content)
        return httpx.Response(200, json=[{"id": KEY_1, "encrypted_key": body["encrypted_key"]}])

    replace = api.mock.patch(f"{SB}/rest/v1/user_gemini_keys").mock(side_effect=saved)

    listed = api.get("/api/v1/me/gemini-keys", headers=GOOD)
    assert listed.json()["data"]["keys"] == [{
        "id": KEY_1, "suffix": "????", "disabled": True, "reason": "UnreadableKey",
    }]
    added = api.post("/api/v1/me/gemini-keys", json={"api_key": "new-account-key"}, headers=GOOD)
    assert added.status_code == 200
    assert added.json()["data"]["id"] == KEY_1
    assert replace.calls.last.request.url.params["id"] == f"eq.{KEY_1}"
    assert replace.calls.last.request.headers["prefer"] == "return=representation"
    replacement = json.loads(replace.calls.last.request.content)
    assert cipher.decrypt(replacement["encrypted_key"].encode()) == b"new-account-key"
    assert replacement["disabled"] is False and replacement["reason"] is None


def test_unreadable_key_replacement_must_be_written(api, monkeypatch):
    _configure(api, monkeypatch)
    old_cipher = Fernet(Fernet.generate_key())
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(old_cipher, KEY_1, "old-account-key"),
    ])
    api.mock.patch(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[])

    result = api.post("/api/v1/me/gemini-keys", json={"api_key": "new-account-key"}, headers=GOOD)
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "GEMINI_KEY_STORAGE_UNAVAILABLE"


def test_remove_only_selected_account_key(api, monkeypatch):
    _configure(api, monkeypatch)
    remove = api.mock.delete(f"{SB}/rest/v1/user_gemini_keys").respond(204)
    result = api.delete(f"/api/v1/me/gemini-keys/{KEY_2}", headers=GOOD)
    assert result.status_code == 200
    assert remove.calls.last.request.url.params["id"] == f"eq.{KEY_2}"
    assert remove.calls.last.request.url.params["owner_id"] == f"eq.{USER_ID}"


def test_legacy_status_still_works_with_multiple_keys(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(cipher, KEY_1, "old-secret", True, "RateLimitError"),
        _row(cipher, KEY_2, "new-secret"),
    ])
    result = api.get("/api/v1/me/gemini-key", headers=GOOD)
    assert result.json()["data"] == {"configured": True, "disabled": False, "reason": "RateLimitError"}


def test_limited_personal_key_rotates_to_next_personal_key(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(cipher, KEY_1, "first-account-key"),
        _row(cipher, KEY_2, "second-account-key"),
    ])
    disabled = api.mock.patch(f"{SB}/rest/v1/user_gemini_keys").respond(204)
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_1, "label_en": "I", "label_vi": "tôi"},
        {"id": CARD_2, "label_en": "want", "label_vi": "muốn"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        if kwargs["api_key"] == "first-account-key":
            raise type("RateLimitError", (Exception,), {})()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [["I", "want"]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_1]}, headers=GOOD)
    assert result.status_code == 200
    assert result.json()["data"]["status"] == "ok"
    assert used == ["first-account-key", "second-account-key"]
    assert disabled.calls.last.request.url.params["id"] == f"eq.{KEY_1}"
    assert json.loads(disabled.calls.last.request.content) == {"disabled": True, "reason": "RateLimitError"}


def test_temporary_personal_service_error_retries_same_key(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(cipher, KEY_1, "personal-test-key"),
    ])
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_1, "label_en": "I", "label_vi": "tôi"},
        {"id": CARD_2, "label_en": "want", "label_vi": "muốn"},
    ])
    calls = 0

    async def fake_completion(**kwargs):
        nonlocal calls
        calls += 1
        assert kwargs["api_key"] == "personal-test-key"
        if calls == 1:
            raise type("ServiceUnavailableError", (Exception,), {})()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
                content='{"rows": [["I", "want"]]}',
        ))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_1]}, headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
    assert calls == 2


def test_disabled_personal_keys_fall_back_to_shared_pool(api, monkeypatch):
    cipher = _configure(api, monkeypatch)
    pool = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    pool.keys = [GeminiKey("shared", "shared-key")]
    api.app.state.gemini_keys = pool
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[
        _row(cipher, KEY_1, "old-key", True, "RateLimitError"),
    ])
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": CARD_1, "label_en": "I", "label_vi": "tôi"},
        {"id": CARD_2, "label_en": "want", "label_vi": "muốn"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [["I", "want"]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    result = api.post("/api/v1/suggestions", json={"selected_ids": [CARD_1]}, headers=GOOD)
    assert result.json()["data"]["status"] == "ok"
    assert used == ["shared-key"]
