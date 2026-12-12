"""Password hashing and JWT issuance.

Argon2id is used through ``pwdlib``. ``passlib`` is deliberately avoided: it is
unmaintained and its bcrypt backend breaks with bcrypt >= 4.1.

The application never stores or logs a plaintext password; only the Argon2id digest
is persisted.
"""

from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Return an Argon2id digest for ``password``."""
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Return True when ``password`` matches the stored digest."""
    try:
        return _password_hash.verify(password, password_hash)
    except Exception:
        # A malformed stored hash must read as "wrong password", never as a 500.
        return False


def create_access_token(subject: str, *, expires_delta: timedelta | None = None) -> tuple[str, int]:
    """Issue a signed access token for ``subject`` (the user id).

    Returns the encoded token and its lifetime in seconds, which the API reports as
    ``expires_in`` so a client can refresh proactively.
    """
    settings = get_settings()
    lifetime = expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    expires_in = int(lifetime.total_seconds())
    issued_at = datetime.now(UTC)

    payload: dict[str, Any] = {
        "sub": subject,
        "iat": int(issued_at.timestamp()),
        "exp": int((issued_at + lifetime).timestamp()),
        "type": "access",
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, expires_in
