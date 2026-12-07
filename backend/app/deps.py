"""Authentication: every protected route needs `Authorization: Bearer <Supabase access token>`."""
import hashlib
import time
from dataclasses import dataclass

import httpx
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import Settings, get_settings
from .errors import AppError
from .supabase import SupabaseUser


bearer_scheme = HTTPBearer(auto_error=False)  # gives the Authorize button in /docs


@dataclass
class CurrentUser:
    id: str
    email: str | None
    token: str


async def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> CurrentUser:
    if creds is None or not creds.credentials.strip():
        raise AppError(401, "AUTH_TOKEN_MISSING", "Authorization: Bearer <token> is required.")
    token = creds.credentials.strip()

    cache: dict = request.app.state.auth_cache
    key = hashlib.sha256(token.encode()).hexdigest()
    hit = cache.get(key)
    now = time.monotonic()
    if hit and hit[0] > now:
        return hit[1]

    # Ask Supabase Auth who owns the token. This checks signature, issuer and expiry.
    try:
        r = await request.app.state.http.get(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers={"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {token}"},
        )
    except httpx.HTTPError as exc:
        raise AppError(503, "DEPENDENCY_UNAVAILABLE", "Authentication service is unreachable.") from exc

    if r.status_code >= 500:
        raise AppError(503, "DEPENDENCY_UNAVAILABLE", "Authentication service is unavailable.")
    if r.status_code != 200:
        expired = "expired" in r.text.lower()
        raise AppError(
            401,
            "AUTH_TOKEN_EXPIRED" if expired else "AUTH_TOKEN_INVALID",
            "The access token has expired." if expired else "The access token is invalid.",
        )
    info = r.json()
    user = CurrentUser(id=info["id"], email=info.get("email"), token=token)
    cache[key] = (now + settings.auth_cache_seconds, user)
    if len(cache) > 1000:  # keep memory bounded
        cache.clear()
    return user


def get_db(
    request: Request,
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> SupabaseUser:
    """A Supabase client that acts as this user, so Row Level Security applies."""
    return SupabaseUser(request.app.state.http, settings, user.token)
