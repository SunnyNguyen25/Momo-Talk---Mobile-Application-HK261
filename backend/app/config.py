from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str
    supabase_publishable_key: str  # public key; the backend never needs the secret key

    signed_url_ttl_seconds: int = 3600
    max_upload_bytes: int = 2 * 1024 * 1024
    auth_cache_seconds: int = 30
    http_timeout_seconds: float = 10.0

    arasaac_api_url: str = "https://api.arasaac.org/v1"
    arasaac_static_url: str = "https://static.arasaac.org/pictograms"
    gemini_api_key: str | None = Field(default=None, validation_alias=AliasChoices("GEMINI_API_KEY", "GEMINI_API"))
    gemini_model: str = "gemini/gemini-3.6-flash"


@lru_cache
def get_settings() -> Settings:
    return Settings()
