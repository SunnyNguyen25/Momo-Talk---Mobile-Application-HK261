"""Thin client that talks to Supabase *as the signed-in user*.

Every normal app call carries the caller's access token, so Postgres Row Level Security
and Storage policies decide what the user may see or change. A separate, optional
server-only client may use a secret key for Gemini key status.
"""
import re
from urllib.parse import quote

import httpx

from .config import Settings
from .errors import AppError


def _json(r: httpx.Response):
    try:
        return r.json()
    except ValueError:
        return {}


def map_postgrest_error(r: httpx.Response) -> AppError:
    body = _json(r)
    body = body if isinstance(body, dict) else {}
    code = str(body.get("code", ""))
    message = body.get("message") or body.get("msg") or "Database request failed."
    if r.status_code == 401 or code in ("PGRST301", "PGRST303"):
        expired = "expired" in message.lower()
        return AppError(401, "AUTH_TOKEN_EXPIRED" if expired else "AUTH_TOKEN_INVALID", message)
    if code == "42501" or r.status_code == 403:
        return AppError(403, "ACCESS_DENIED", "You do not have access to this item.")
    if code == "23505":
        return AppError(409, "DUPLICATE_NAME", "An item with this name already exists.")
    if code == "23503":
        return AppError(422, "UNKNOWN_REFERENCE", "A referenced item does not exist.")
    if code in ("23514", "23502", "22P02", "22001", "22023"):
        return AppError(422, "VALIDATION_ERROR", message)
    if r.status_code >= 500:
        return AppError(503, "DEPENDENCY_UNAVAILABLE", "The database is unavailable.")
    return AppError(400, "BAD_REQUEST", message)


class SupabaseUser:
    def __init__(self, http: httpx.AsyncClient, settings: Settings, token: str):
        self.http = http
        self.settings = settings
        self.base = settings.supabase_url.rstrip("/")
        self.token = token

    # ---------------------------------------------------------------- plumbing
    def _headers(self, extra: dict | None = None) -> dict:
        h = {
            "apikey": self.settings.supabase_publishable_key,
            "Authorization": f"Bearer {self.token}",
        }
        if extra:
            h.update(extra)
        return h

    async def _send(self, method: str, url: str, **kw) -> httpx.Response:
        headers = self._headers(kw.pop("headers", None))
        try:
            return await self.http.request(method, url, headers=headers, **kw)
        except httpx.HTTPError as exc:
            raise AppError(503, "DEPENDENCY_UNAVAILABLE", "Supabase is unreachable.") from exc

    # ---------------------------------------------------------------- database
    async def table(self, method: str, table: str, *, params=None, json=None, count=False):
        """Returns (rows, total). `total` is only filled when count=True."""
        prefer = []
        if method in ("POST", "PATCH", "DELETE"):
            prefer.append("return=representation")
        if count:
            prefer.append("count=exact")
        headers = {"Prefer": ",".join(prefer)} if prefer else None
        r = await self._send(
            method, f"{self.base}/rest/v1/{table}", params=params, json=json, headers=headers
        )
        if r.status_code >= 400:
            raise map_postgrest_error(r)
        rows = _json(r) if r.content else []
        total = None
        if count:
            m = re.search(r"/(\d+)$", r.headers.get("content-range", ""))
            total = int(m.group(1)) if m else None
        return rows, total

    # ----------------------------------------------------------------- storage
    async def sign(self, bucket: str, paths: list[str]) -> dict[str, str]:
        """Batch-create short-lived signed URLs for private files."""
        if not paths:
            return {}
        r = await self._send(
            "POST",
            f"{self.base}/storage/v1/object/sign/{bucket}",
            json={"expiresIn": self.settings.signed_url_ttl_seconds, "paths": paths},
        )
        if r.status_code >= 400:
            raise AppError(503, "DEPENDENCY_UNAVAILABLE", "Storage is unavailable.")
        out = {}
        for item in _json(r):
            url = item.get("signedURL")
            if url and not item.get("error"):
                if not url.startswith("/storage/v1"):
                    url = "/storage/v1" + url
                out[item["path"]] = self.base + url
        return out

    async def upload(self, bucket: str, path: str, data: bytes, content_type: str) -> None:
        r = await self._send(
            "POST",
            f"{self.base}/storage/v1/object/{bucket}/{quote(path)}",
            content=data,
            headers={"Content-Type": content_type, "x-upsert": "false"},
        )
        if r.status_code == 403:
            raise AppError(403, "ACCESS_DENIED", "You may not upload to this location.")
        if r.status_code >= 400:
            raise AppError(503, "DEPENDENCY_UNAVAILABLE", "Image upload failed.")

    async def remove(self, bucket: str, paths: list[str]) -> None:
        """Best-effort delete; a leftover file must never fail the main request."""
        if not paths:
            return
        try:
            await self._send(
                "DELETE", f"{self.base}/storage/v1/object/{bucket}", json={"prefixes": paths}
            )
        except AppError:
            pass

    def public_url(self, bucket: str, path: str) -> str:
        return f"{self.base}/storage/v1/object/public/{bucket}/{quote(path)}"
