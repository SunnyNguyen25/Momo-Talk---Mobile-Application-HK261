"""Server-only, encrypted Gemini credentials attached to Supabase Auth users."""

import logging

import httpx
from cryptography.fernet import Fernet, InvalidToken

from ..config import Settings
from ..errors import AppError

log = logging.getLogger("momotalk")


class UserGeminiKeys:
    def __init__(self, http: httpx.AsyncClient, settings: Settings, token: str):
        if not settings.gemini_key_encryption_key:
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.")
        try:
            self.cipher = Fernet(settings.gemini_key_encryption_key.encode())
        except (ValueError, TypeError) as exc:
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.") from exc
        self.http = http
        self.url = f"{settings.supabase_url.rstrip('/')}/rest/v1/user_gemini_keys"
        self.headers = {"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {token}"}

    async def _request(self, method: str, **kwargs) -> httpx.Response:
        try:
            headers = {**self.headers, **kwargs.pop("headers", {})}
            response = await self.http.request(method, self.url, headers=headers, **kwargs)
            response.raise_for_status()
            return response
        except httpx.HTTPError as exc:
            log.warning("Personal Gemini key storage unavailable: %s", type(exc).__name__)
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.") from exc

    async def status(self, user_id: str) -> dict:
        response = await self._request("GET", params={"select": "disabled,reason", "owner_id": f"eq.{user_id}"})
        rows = response.json()
        return {"configured": bool(rows), "disabled": bool(rows and rows[0]["disabled"]),
                "reason": rows[0].get("reason") if rows else None}

    async def available_key(self, user_id: str) -> str | None:
        response = await self._request("GET", params={"select": "encrypted_key,disabled", "owner_id": f"eq.{user_id}"})
        rows = response.json()
        if not rows or rows[0]["disabled"]:
            return None
        try:
            return self.cipher.decrypt(rows[0]["encrypted_key"].encode()).decode()
        except (InvalidToken, ValueError, UnicodeError) as exc:
            log.warning("Personal Gemini key cannot be decrypted for user %s", user_id)
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.") from exc

    async def save(self, user_id: str, api_key: str) -> None:
        encrypted = self.cipher.encrypt(api_key.encode()).decode()
        await self._request(
            "POST", params={"on_conflict": "owner_id"},
            json={"owner_id": user_id, "encrypted_key": encrypted, "disabled": False, "reason": None},
            headers={**self.headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
        )

    async def remove(self, user_id: str) -> None:
        await self._request("DELETE", params={"owner_id": f"eq.{user_id}"})

    async def disable(self, user_id: str, reason: str) -> None:
        await self._request("PATCH", params={"owner_id": f"eq.{user_id}"},
                            json={"disabled": True, "reason": reason})
