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
from app.core.errors import InvalidToken, TokenExpired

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


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify a token's signature and expiry and return its claims.

    Raises ``TokenExpired`` for a well-formed but expired token and ``InvalidToken`` for
    everything else (bad signature, wrong algorithm, wrong purpose, unusable subject), so
    callers get a precise error code without parsing exceptions themselves.
    """
    settings = get_settings()

    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.ExpiredSignatureError as exc:
        raise TokenExpired() from exc
    except jwt.InvalidTokenError as exc:
        raise InvalidToken() from exc

    if payload.get("type") != "access":
        raise InvalidToken("Only access tokens can be used for authentication.")

    subject = payload.get("sub")
    if not isinstance(subject, str) or not subject.isdigit():
        raise InvalidToken("The token does not contain a valid subject.")

    return payload
