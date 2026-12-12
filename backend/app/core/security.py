"""Password hashing and verification.

Argon2id is used through ``pwdlib``. ``passlib`` is deliberately avoided: it is
unmaintained and its bcrypt backend breaks with bcrypt >= 4.1.

The application never stores or logs a plaintext password; only the Argon2id digest
is persisted.
"""

from pwdlib import PasswordHash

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
