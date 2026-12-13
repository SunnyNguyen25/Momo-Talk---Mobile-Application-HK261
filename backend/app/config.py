from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str
    supabase_publishable_key: str  # public key for user-scoped data requests
    supabase_secret_key: str | None = None  # server-only key for Gemini credential tables
    gemini_key_encryption_key: str | None = None  # Fernet key for per-user Gemini credentials

    signed_url_ttl_seconds: int = 3600
    max_upload_bytes: int = 2 * 1024 * 1024
    auth_cache_seconds: int = 30
    http_timeout_seconds: float = 10.0

    arasaac_api_url: str = "https://api.arasaac.org/v1"
    arasaac_static_url: str = "https://static.arasaac.org/pictograms"
    gemini_model: str = "gemini/gemini-3.5-flash-lite"


@lru_cache
def get_settings() -> Settings:
    return Settings()
