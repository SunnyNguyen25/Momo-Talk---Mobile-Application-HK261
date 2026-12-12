import json
from types import SimpleNamespace
from pathlib import Path

import litellm
from cryptography.fernet import Fernet

from app.config import get_settings
from app.services.gemini_keys import GeminiKey, GeminiKeyPool
from tests.conftest import GOOD, SB, USER_ID


def _configure(api, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "supabase_secret_key", None)
    cipher_key = Fernet.generate_key().decode()
    monkeypatch.setattr(settings, "gemini_key_encryption_key", cipher_key)
    api.app.state.gemini_keys = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    return cipher_key


def test_personal_key_is_encrypted_and_never_returned(api, monkeypatch):
    cipher_key = _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(200, json=[])
    save = api.mock.post(f"{SB}/rest/v1/user_gemini_keys").respond(201, json={})
    remove = api.mock.delete(f"{SB}/rest/v1/user_gemini_keys").respond(204)

    status = api.get("/api/v1/me/gemini-key", headers=GOOD)
    assert status.json()["data"] == {"configured": False, "disabled": False, "reason": None}
    result = api.put("/api/v1/me/gemini-key", json={"api_key": "personal-test-key"}, headers=GOOD)
    assert result.json()["data"] == {"configured": True, "disabled": False, "reason": None}
    assert "personal-test-key" not in result.text
    body = json.loads(save.calls.last.request.content)
    assert body["owner_id"] == USER_ID
    assert Fernet(cipher_key.encode()).decrypt(body["encrypted_key"].encode()) == b"personal-test-key"
    assert save.calls.last.request.headers["apikey"] == "sb_publishable_test"
    assert save.calls.last.request.headers["authorization"] == "Bearer good"

    deleted = api.delete("/api/v1/me/gemini-key", headers=GOOD)
    assert deleted.json()["data"] == {"configured": False, "disabled": False, "reason": None}
    assert remove.calls.last.request.url.params["owner_id"] == f"eq.{USER_ID}"


def test_disabled_key_status_explains_why_it_needs_replacing(api, monkeypatch):
    _configure(api, monkeypatch)
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(
        200, json=[{"disabled": True, "reason": "RateLimitError"}])
    response = api.get("/api/v1/me/gemini-key", headers=GOOD)
    assert response.json()["data"] == {"configured": True, "disabled": True, "reason": "RateLimitError"}


def test_suggestions_prefer_account_key(api, monkeypatch):
    cipher_key = _configure(api, monkeypatch)
    encrypted = Fernet(cipher_key.encode()).encrypt(b"account-key").decode()
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(
        200, json=[{"encrypted_key": encrypted, "disabled": False}])
    first = "22222222-2222-2222-2222-222222222222"
    second = "33333333-3333-3333-3333-333333333333"
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": first, "label_vi": "tôi", "label_en": "I"},
        {"id": second, "label_vi": "nước", "label_en": "water"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [[1, 2]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [first]}, headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
    assert used == ["account-key"]


def test_limited_account_key_falls_back_to_shared_key(api, monkeypatch):
    cipher_key = _configure(api, monkeypatch)
    pool = GeminiKeyPool(Path(__file__).parent / "__missing_keys__.json")
    pool.keys = [GeminiKey("shared", "shared-key")]
    api.app.state.gemini_keys = pool
    encrypted = Fernet(cipher_key.encode()).encrypt(b"account-key").decode()
    api.mock.get(f"{SB}/rest/v1/user_gemini_keys").respond(
        200, json=[{"encrypted_key": encrypted, "disabled": False}])
    disabled = api.mock.patch(f"{SB}/rest/v1/user_gemini_keys").respond(204)
    api.mock.post(f"{SB}/rest/v1/gemini_key_state").respond(201, json={})
    first = "22222222-2222-2222-2222-222222222222"
    second = "33333333-3333-3333-3333-333333333333"
    api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[
        {"id": first, "label_vi": "tôi", "label_en": "I"},
        {"id": second, "label_vi": "nước", "label_en": "water"},
    ])
    used = []

    async def fake_completion(**kwargs):
        used.append(kwargs["api_key"])
        if kwargs["api_key"] == "account-key":
            raise type("RateLimitError", (Exception,), {})()
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"rows": [[1, 2]]}'))])

    monkeypatch.setattr(litellm, "acompletion", fake_completion)
    response = api.post("/api/v1/suggestions", json={"selected_ids": [first]}, headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"]["status"] == "ok"
    assert used == ["account-key", "shared-key"]
    assert json.loads(disabled.calls.last.request.content) == {"disabled": True, "reason": "RateLimitError"}
    assert disabled.calls.last.request.url.params["owner_id"] == f"eq.{USER_ID}"
