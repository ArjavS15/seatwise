"""Small helpers shared by the API tests."""

from typing import Any

from fastapi.testclient import TestClient

DEFAULT_PASSWORD = "Secret123!"


def register(
    client: TestClient,
    *,
    email: str = "user@example.com",
    password: str = DEFAULT_PASSWORD,
    full_name: str = "Test User",
    **overrides: Any,
) -> Any:
    payload: dict[str, Any] = {"full_name": full_name, "email": email, "password": password}
    payload.update(overrides)
    return client.post("/api/auth/register", json=payload)


def login(client: TestClient, *, email: str = "user@example.com", password: str = DEFAULT_PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register_and_login(client: TestClient, **kwargs: Any) -> str:
    """Register a user and return a usable access token."""
    response = register(client, **kwargs)
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def assert_error(response: Any, *, status: int, code: str) -> dict[str, Any]:
    """Assert the agreed error envelope: status, stable code, human message."""
    assert response.status_code == status, (
        f"expected {status}, got {response.status_code}: {response.text}"
    )
    body = response.json()
    assert "error" in body, body
    error = body["error"]
    assert error["code"] == code, error
    assert error["message"], "error messages must never be empty"
    return error
