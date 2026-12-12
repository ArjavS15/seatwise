"""Authentication: registration, login, token issuance and token validation.

These tests describe the agreed contract before the implementation exists. They are
written against HTTP and the database only, so a missing feature fails as an assertion
about behaviour rather than as an import error.
"""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from app.core.config import get_settings
from app.models import User, UserRole
from sqlalchemy import select

from tests.helpers import DEFAULT_PASSWORD, assert_error, auth_headers, login, register

settings = get_settings()
SECRET = settings.jwt_secret_key
ALGORITHM = settings.jwt_algorithm


def make_token(
    *,
    subject: str = "1",
    expires_in_seconds: int = 300,
    secret: str | None = None,
    algorithm: str = "HS256",
    token_type: str = "access",
) -> str:
    """Build a JWT independently of the application, so token forgery can be tested."""
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": subject,
            "iat": int((now - timedelta(seconds=5)).timestamp()),
            "exp": int((now + timedelta(seconds=expires_in_seconds)).timestamp()),
            "type": token_type,
        },
        secret if secret is not None else SECRET,
        algorithm=algorithm,
    )


# --------------------------------------------------------------------------- registration


def test_register_creates_user_and_returns_access_token(client) -> None:
    response = register(
        client, email="ada@example.com", full_name="Ada Lovelace", password="Secret123!"
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]

    user = body["user"]
    assert user["email"] == "ada@example.com"
    assert user["full_name"] == "Ada Lovelace"
    assert user["role"] == "USER"
    assert user["is_active"] is True
    assert isinstance(user["id"], int)
    assert "password" not in user
    assert "password_hash" not in user


def test_register_returns_a_token_that_identifies_the_new_user(client) -> None:
    response = register(client, email="grace@example.com")
    assert response.status_code == 201, response.text

    body = response.json()
    claims = jwt.decode(body["access_token"], SECRET, algorithms=[ALGORITHM])
    assert claims["sub"] == str(body["user"]["id"])
    assert claims["type"] == "access"
    assert claims["exp"] > claims["iat"]


def test_register_stores_an_argon2_hash_never_the_plaintext(client, db_session) -> None:
    response = register(client, email="hash@example.com", password="PlainText123!")
    assert response.status_code == 201, response.text

    stored = db_session.scalar(select(User).where(User.email == "hash@example.com"))
    assert stored is not None
    assert stored.password_hash != "PlainText123!"
    assert stored.password_hash.startswith("$argon2id$")


def test_register_rejects_duplicate_email(client) -> None:
    assert register(client, email="dupe@example.com").status_code == 201

    response = register(client, email="dupe@example.com")

    assert_error(response, status=409, code="EMAIL_ALREADY_REGISTERED")


def test_register_duplicate_email_check_is_case_insensitive(client) -> None:
    assert register(client, email="case@example.com").status_code == 201

    response = register(client, email="CASE@Example.com")

    assert_error(response, status=409, code="EMAIL_ALREADY_REGISTERED")


def test_register_trims_and_lowercases_the_email(client, db_session) -> None:
    response = register(client, email="  Mixed@Example.COM  ")

    assert response.status_code == 201, response.text
    assert response.json()["user"]["email"] == "mixed@example.com"

    stored = db_session.scalar(select(User).where(User.email == "mixed@example.com"))
    assert stored is not None


def test_register_rejects_invalid_email(client) -> None:
    response = register(client, email="not-an-email")

    assert_error(response, status=422, code="VALIDATION_ERROR")


@pytest.mark.parametrize("missing_field", ["full_name", "email", "password"])
def test_register_rejects_missing_required_fields(client, missing_field: str) -> None:
    payload = {"full_name": "Test User", "email": "missing@example.com", "password": "Secret123!"}
    del payload[missing_field]

    response = client.post("/api/auth/register", json=payload)

    assert_error(response, status=422, code="VALIDATION_ERROR")


def test_register_rejects_short_password(client) -> None:
    response = register(client, email="short@example.com", password="short")

    assert_error(response, status=422, code="VALIDATION_ERROR")


def test_register_ignores_role_supplied_by_the_client(client) -> None:
    """The client must never be able to choose its own role."""
    response = register(client, email="escalate@example.com", role="ADMIN")

    assert response.status_code == 201, response.text
    assert response.json()["user"]["role"] == "USER"


# ----------------------------------------------------------------------------------- login


def test_login_returns_a_token_and_the_user(client) -> None:
    assert register(client, email="login@example.com").status_code == 201

    response = login(client, email="login@example.com", password=DEFAULT_PASSWORD)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "login@example.com"
    claims = jwt.decode(body["access_token"], SECRET, algorithms=[ALGORITHM])
    assert claims["sub"] == str(body["user"]["id"])


def test_login_email_is_case_insensitive(client) -> None:
    assert register(client, email="case.login@example.com").status_code == 201

    response = login(client, email="CASE.LOGIN@example.com", password=DEFAULT_PASSWORD)

    assert response.status_code == 200, response.text


def test_login_with_wrong_password_is_rejected(client) -> None:
    assert register(client, email="wrong@example.com").status_code == 201

    response = login(client, email="wrong@example.com", password="WrongPassword123!")

    assert_error(response, status=401, code="INVALID_CREDENTIALS")


def test_login_with_unknown_email_is_rejected(client) -> None:
    response = login(client, email="nobody@example.com", password=DEFAULT_PASSWORD)

    assert_error(response, status=401, code="INVALID_CREDENTIALS")


def test_login_does_not_reveal_whether_an_account_exists(client) -> None:
    """Wrong password and unknown email must be indistinguishable to an attacker."""
    assert register(client, email="enum@example.com").status_code == 201

    wrong_password = login(client, email="enum@example.com", password="WrongPassword123!")
    unknown_email = login(client, email="unknown@example.com", password=DEFAULT_PASSWORD)

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_login_for_inactive_account_is_forbidden(client, db_session) -> None:
    assert register(client, email="inactive@example.com").status_code == 201
    user = db_session.scalar(select(User).where(User.email == "inactive@example.com"))
    user.is_active = False
    db_session.commit()

    response = login(client, email="inactive@example.com", password=DEFAULT_PASSWORD)

    assert_error(response, status=403, code="ACCOUNT_INACTIVE")


# ------------------------------------------------------------------------------ current user


def test_me_requires_authentication(client) -> None:
    response = client.get("/api/auth/me")

    assert response.status_code == 401, response.text
    assert response.headers.get("WWW-Authenticate") == "Bearer"
    assert response.json()["error"]["code"] == "TOKEN_MISSING"


def test_me_returns_the_authenticated_user(client) -> None:
    register_response = register(client, email="me@example.com", full_name="Me Myself")
    token = register_response.json()["access_token"]

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert response.status_code == 200, response.text
    assert response.json()["email"] == "me@example.com"
    assert response.json()["full_name"] == "Me Myself"


def test_me_rejects_malformed_token(client) -> None:
    response = client.get("/api/auth/me", headers=auth_headers("this-is-not-a-jwt"))

    assert_error(response, status=401, code="INVALID_TOKEN")


def test_me_rejects_token_signed_with_the_wrong_secret(client) -> None:
    token = make_token(secret="a-different-secret-entirely-0123456789")

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert_error(response, status=401, code="INVALID_TOKEN")


def test_me_rejects_expired_token(client) -> None:
    token = make_token(expires_in_seconds=-60)

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert_error(response, status=401, code="TOKEN_EXPIRED")


def test_me_rejects_token_for_an_unknown_user(client) -> None:
    token = make_token(subject="999999")

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert_error(response, status=401, code="INVALID_TOKEN")


def test_me_rejects_token_with_a_non_numeric_subject(client) -> None:
    token = make_token(subject="not-a-user-id")

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert_error(response, status=401, code="INVALID_TOKEN")


def test_me_rejects_token_of_a_user_deactivated_after_issue(client, db_session) -> None:
    token = register(client, email="revoked@example.com").json()["access_token"]
    user = db_session.scalar(select(User).where(User.email == "revoked@example.com"))
    user.is_active = False
    db_session.commit()

    response = client.get("/api/auth/me", headers=auth_headers(token))

    assert_error(response, status=403, code="ACCOUNT_INACTIVE")


# ---------------------------------------------------------------------------- authorisation


def test_require_admin_rejects_a_normal_user(db_session) -> None:
    from app.core.dependencies import require_admin
    from app.core.errors import AppError

    user = User(
        full_name="Normal User",
        email="normal@example.com",
        password_hash="$argon2id$placeholder",
        role=UserRole.USER,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    with pytest.raises(AppError) as exc_info:
        require_admin(current_user=user)

    # The dependency raises the domain error (not a bare HTTPException) so that the
    # application's single error handler renders the documented envelope.
    assert exc_info.value.status_code == 403
    assert exc_info.value.code == "FORBIDDEN"


def test_require_admin_allows_an_admin(db_session) -> None:
    from app.core.dependencies import require_admin

    admin = User(
        full_name="Admin User",
        email="admin@example.com",
        password_hash="$argon2id$placeholder",
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)

    assert require_admin(current_user=admin) is admin
