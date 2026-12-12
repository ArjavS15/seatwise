"""Application configuration loaded from the environment.

Every secret is supplied through environment variables (see ``.env.example``);
nothing sensitive has a working default in production.
"""

from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_SECRET = "dev-only-secret-change-me-0123456789abcdef"


class Settings(BaseSettings):
    """Runtime settings, read from environment variables and ``backend/.env``."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Seatwise API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    api_prefix: str = "/api"

    database_url: str = "postgresql+psycopg://seatwise:seatwise@localhost:5433/seatwise"
    test_database_url: str = "postgresql+psycopg://seatwise:seatwise@localhost:5433/seatwise_test"

    jwt_secret_key: str = _DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Comma-separated in the environment, e.g. "http://localhost:5173,http://127.0.0.1:5173".
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    seed_admin_email: str = "admin@seatwise.dev"
    seed_admin_password: str = ""
    seed_admin_full_name: str = "Seatwise Admin"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @model_validator(mode="after")
    def _guard_production_secrets(self) -> "Settings":
        weak_secret = self.jwt_secret_key == _DEFAULT_SECRET or len(self.jwt_secret_key) < 32
        if self.is_production and weak_secret:
            raise ValueError("JWT_SECRET_KEY must be set to at least 32 characters in production.")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings instance (cached by FastAPI dependency)."""
    return Settings()
