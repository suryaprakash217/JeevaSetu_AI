"""
Central application configuration via environment variables.
All secrets and credentials are loaded from environment — never hard-coded.
"""
from __future__ import annotations

from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # ── Application ───────────────────────────────────────────────────────────
    APP_NAME: str = "JeevaSetu AI"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False
    SECRET_KEY: str  # REQUIRED — generate with: openssl rand -hex 32
    API_BASE_URL: str = "http://localhost:8000"
    FRONTEND_URL: str = "http://localhost:5173"

    # ── Database ──────────────────────────────────────────────────────────────
    DATABASE_URL: str  # REQUIRED — postgresql+asyncpg://user:pass@host/db

    # ── Auth ──────────────────────────────────────────────────────────────────
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    JWT_ALGORITHM: str = "HS256"

    # ── IBM watsonx.ai / Granite ──────────────────────────────────────────────
    # All IBM credentials MUST be set via environment variables.
    IBM_WATSONX_API_KEY: str = ""          # IBM Cloud API key
    IBM_WATSONX_URL: str = ""              # e.g. https://us-south.ml.cloud.ibm.com
    IBM_WATSONX_PROJECT_ID: str = ""       # watsonx.ai project ID
    IBM_GRANITE_MODEL_ID: str = "ibm/granite-13b-instruct-v2"
    IBM_GRANITE_MAX_TOKENS: int = 1024
    IBM_GRANITE_TEMPERATURE: float = 0.3

    # ── Voice / STT ───────────────────────────────────────────────────────────
    STT_PROVIDER: str = "browser"          # browser | ibm_watson | google | azure
    # IBM Watson STT (optional)
    IBM_WATSON_STT_API_KEY: str = ""
    IBM_WATSON_STT_URL: str = ""
    # Google STT (optional)
    GOOGLE_CLOUD_STT_CREDENTIALS_JSON: str = ""
    # Azure STT (optional)
    AZURE_STT_KEY: str = ""
    AZURE_STT_REGION: str = ""

    # ── CORS ─────────────────────────────────────────────────────────────────
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:3000"]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors(cls, v):
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",")]
        return v

    # ── Notifications (optional) ──────────────────────────────────────────────
    EXOTEL_SID: str = ""
    EXOTEL_TOKEN: str = ""
    EXOTEL_CALLER_ID: str = ""
    WHATSAPP_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""

    # ── Redis (optional — for caching/queues) ─────────────────────────────────
    REDIS_URL: str = ""

    @property
    def is_ibm_configured(self) -> bool:
        return bool(self.IBM_WATSONX_API_KEY and self.IBM_WATSONX_URL and self.IBM_WATSONX_PROJECT_ID)

    @property
    def db_url(self) -> str:
        return self.DATABASE_URL


settings = Settings()  # type: ignore[call-arg]
