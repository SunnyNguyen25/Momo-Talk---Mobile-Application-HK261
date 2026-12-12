"""Load server-side Gemini credentials from a private JSON file."""

import asyncio
import json
import logging
import os
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import httpx

from ..config import Settings

log = logging.getLogger("momotalk")


@dataclass(frozen=True)
class GeminiKey:
    id: str
    value: str = field(repr=False)


def default_keys_file() -> Path:
    """Use the Render secret file when deployed, otherwise the private local JSON."""
    secret_file = Path("/etc/secrets/gemini_keys.json")
    return secret_file if secret_file.is_file() else Path(__file__).resolve().parents[2] / "gemini_keys.json"


def load_gemini_keys(path: Path) -> tuple[list[GeminiKey], set[str]]:
    """Return configured keys and IDs manually disabled in the JSON file."""
    if not path.is_file():
        return [], set()
    document = json.loads(path.read_text(encoding="utf-8"))
    entries = document.get("keys") if isinstance(document, dict) else None
    if not isinstance(entries, list):
        raise ValueError("Gemini keys JSON must contain a keys array")

    keys: list[GeminiKey] = []
    disabled: set[str] = set()
    seen_ids: set[str] = set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("Each Gemini key must be an object")
        key_id, value = entry.get("id"), entry.get("api_key")
        if not isinstance(key_id, str) or not key_id.strip() or not isinstance(value, str) or not value.strip():
            raise ValueError("Each Gemini key needs a nonempty id and api_key")
        if key_id in seen_ids:
            raise ValueError("Gemini key IDs must be unique")
        if not isinstance(entry.get("disabled", False), bool):
            raise ValueError("Gemini key disabled must be true or false")
        seen_ids.add(key_id)
        keys.append(GeminiKey(key_id, value.strip()))
        if entry.get("disabled", False):
            disabled.add(key_id)
    return keys, disabled


class GeminiKeyPool:
    def __init__(self, path: Path | None = None):
        self._file = path or default_keys_file()
        self.keys, self.disabled = load_gemini_keys(self._file)
        self.cursor = 0
        self._persist_lock = asyncio.Lock()

    async def sync_disabled(self, http: httpx.AsyncClient, settings: Settings) -> None:
        """Restore permanent disables after a Render restart."""
        if not settings.supabase_secret_key:
            return
        try:
            response = await http.get(
                f"{settings.supabase_url.rstrip('/')}/rest/v1/gemini_key_state",
                params={"select": "key_id,disabled", "disabled": "eq.true"},
                headers={"apikey": settings.supabase_secret_key},
            )
            response.raise_for_status()
            known = {key.id for key in self.keys}
            self.disabled.update(row["key_id"] for row in response.json() if row.get("key_id") in known)
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            log.warning("Could not restore disabled Gemini key status")

    def take(self, tried: set[str]) -> GeminiKey | None:
        if not self.keys:
            return None
        for offset in range(len(self.keys)):
            index = (self.cursor + offset) % len(self.keys)
            key = self.keys[index]
            if key.id not in self.disabled and key.id not in tried:
                self.cursor = (index + 1) % len(self.keys)
                return key
        return None

    async def disable(self, key_id: str, reason: str, http: httpx.AsyncClient, settings: Settings) -> None:
        self.disabled.add(key_id)
        async with self._persist_lock:
            if self._file:
                try:
                    document = json.loads(self._file.read_text(encoding="utf-8"))
                    for entry in document["keys"]:
                        if entry["id"] == key_id:
                            entry["disabled"] = True
                            entry["reason"] = reason
                    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=self._file.parent, delete=False) as output:
                        json.dump(document, output, ensure_ascii=False, indent=2)
                        output.write("\n")
                        temp_name = output.name
                    try:
                        os.replace(temp_name, self._file)
                    finally:
                        if os.path.exists(temp_name):
                            os.unlink(temp_name)
                except (OSError, ValueError, KeyError, TypeError):
                    # Render Free has no persistent writable disk; Supabase stores the durable marker.
                    log.warning("Could not update Gemini key JSON status for %s", key_id)
            if settings.supabase_secret_key:
                try:
                    response = await http.post(
                        f"{settings.supabase_url.rstrip('/')}/rest/v1/gemini_key_state",
                        params={"on_conflict": "key_id"},
                        json={"key_id": key_id, "disabled": True, "reason": reason},
                        headers={"apikey": settings.supabase_secret_key,
                                 "Prefer": "resolution=merge-duplicates,return=minimal"},
                    )
                    response.raise_for_status()
                except httpx.HTTPError:
                    log.warning("Could not persist Gemini key status for %s", key_id)
