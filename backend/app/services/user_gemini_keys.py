"""Encrypted Gemini credentials belonging to one Supabase Auth account."""

import hmac
import logging

import httpx
from cryptography.fernet import Fernet, InvalidToken

from ..config import Settings
from ..errors import AppError

log = logging.getLogger("momotalk")
MAX_ACCOUNT_KEYS = 10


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
        except httpx.HTTPStatusError as exc:
            try:
                code = exc.response.json().get("code", "unknown")
            except (ValueError, AttributeError):
                code = "unknown"
            log.warning("Personal Gemini key storage unavailable: HTTP %s (%s)", exc.response.status_code, code)
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.") from exc
        except httpx.HTTPError as exc:
            log.warning("Personal Gemini key storage unavailable: %s", type(exc).__name__)
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key storage is unavailable.") from exc

    def _decrypt(self, encrypted: str) -> str:
        try:
            return self.cipher.decrypt(encrypted.encode()).decode()
        except (InvalidToken, ValueError, UnicodeError) as exc:
            raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "A saved Gemini key cannot be read.") from exc

    async def _rows(self, user_id: str) -> list[dict]:
        response = await self._request("GET", params={
            "select": "id,encrypted_key,disabled,reason,created_at",
            "owner_id": f"eq.{user_id}", "order": "created_at.asc,id.asc",
        })
        return response.json()

    async def status(self, user_id: str) -> dict:
        rows = await self._rows(user_id)
        keys = []
        for row in rows:
            try:
                suffix = self._decrypt(row["encrypted_key"])[-4:]
                disabled, reason = row["disabled"], row.get("reason")
            except AppError:
                suffix, disabled, reason = "????", True, "UnreadableKey"
            keys.append({"id": row["id"], "suffix": suffix, "disabled": disabled, "reason": reason})
        return {"keys": keys, "limit": MAX_ACCOUNT_KEYS}

    async def legacy_status(self, user_id: str) -> dict:
        keys = (await self.status(user_id))["keys"]
        return {"configured": bool(keys), "disabled": bool(keys) and all(k["disabled"] for k in keys),
                "reason": next((k["reason"] for k in keys if k["disabled"]), None)}

    async def available_keys(self, user_id: str) -> list[tuple[str, str]]:
        keys = []
        for row in await self._rows(user_id):
            if row["disabled"]:
                continue
            try:
                keys.append((row["id"], self._decrypt(row["encrypted_key"])))
            except AppError:
                log.warning("Saved Gemini key %s cannot be decrypted; check the server encryption key", row["id"])
        return keys

    async def save(self, user_id: str, api_key: str) -> dict:
        rows = await self._rows(user_id)
        unreadable_id = None
        for row in rows:
            try:
                existing = self._decrypt(row["encrypted_key"])
            except AppError:
                unreadable_id = unreadable_id or row["id"]
                continue
            if hmac.compare_digest(existing, api_key):
                raise AppError(409, "GEMINI_KEY_DUPLICATE", "This Gemini key is already saved.")
        encrypted = self.cipher.encrypt(api_key.encode()).decode()
        if unreadable_id:
            response = await self._request(
                "PATCH", params={"owner_id": f"eq.{user_id}", "id": f"eq.{unreadable_id}"},
                json={"encrypted_key": encrypted, "disabled": False, "reason": None},
                headers={"Prefer": "return=representation"},
            )
            saved = response.json()
            if not saved or saved[0].get("id") != unreadable_id or saved[0].get("encrypted_key") != encrypted:
                raise AppError(503, "GEMINI_KEY_STORAGE_UNAVAILABLE", "Gemini key could not be saved.")
            return {"id": unreadable_id, "suffix": api_key[-4:], "disabled": False, "reason": None}
        if len(rows) >= MAX_ACCOUNT_KEYS:
            raise AppError(409, "GEMINI_KEY_LIMIT", f"An account can save up to {MAX_ACCOUNT_KEYS} Gemini keys.")
        response = await self._request(
            "POST", json={"owner_id": user_id, "encrypted_key": encrypted},
            headers={"Prefer": "return=representation"},
        )
        return {"id": response.json()[0]["id"], "suffix": api_key[-4:], "disabled": False, "reason": None}

    async def remove(self, user_id: str, key_id: str) -> None:
        await self._request("DELETE", params={"owner_id": f"eq.{user_id}", "id": f"eq.{key_id}"})

    async def remove_first(self, user_id: str) -> None:
        rows = await self._rows(user_id)
        if rows:
            await self.remove(user_id, rows[0]["id"])

    async def disable(self, user_id: str, key_id: str, reason: str) -> None:
        await self._request("PATCH", params={"owner_id": f"eq.{user_id}", "id": f"eq.{key_id}"},
                            json={"disabled": True, "reason": reason})
