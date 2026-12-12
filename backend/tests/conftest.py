import os

os.environ["SUPABASE_URL"] = "https://test.supabase.co"
os.environ["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test"

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.main import create_app
from app.config import get_settings
from app.services.gemini_keys import GeminiKeyPool

SB = "https://test.supabase.co"
USER_ID = "11111111-1111-1111-1111-111111111111"
GOOD = {"Authorization": "Bearer good"}


def _auth(request: httpx.Request):
    token = request.headers.get("authorization", "")
    if token == "Bearer good":
        return httpx.Response(200, json={"id": USER_ID, "email": "u@example.com"})
    if token == "Bearer expired":
        return httpx.Response(401, json={"code": 401, "msg": "invalid JWT: token is expired"})
    return httpx.Response(401, json={"code": 401, "msg": "invalid JWT"})


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_key_encryption_key", None)
    with respx.mock(assert_all_called=False) as mock:
        mock.get(f"{SB}/auth/v1/user").mock(side_effect=_auth)
        with TestClient(create_app()) as client:
            client.app.state.gemini_keys = GeminiKeyPool(tmp_path / "no-keys.json")
            client.mock = mock
            yield client
