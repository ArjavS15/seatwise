"""Small helpers shared by the API tests."""

import re
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Booking, BookingStatus, Event, User

DEFAULT_PASSWORD = "Secret123!"
BOOKING_REFERENCE_PATTERN = re.compile(r"^SW-[0-9A-HJKMNP-TV-Z]{8}$")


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


# ------------------------------------------------------------------------------- events


def future_datetime(*, days: int = 30) -> datetime:
    return (datetime.now(UTC) + timedelta(days=days)).replace(microsecond=0)


def past_datetime(*, days: int = 2) -> datetime:
    return (datetime.now(UTC) - timedelta(days=days)).replace(microsecond=0)


def event_payload(**overrides: Any) -> dict[str, Any]:
    """A valid event payload; override individual fields per test."""
    payload: dict[str, Any] = {
        "event_code": "SW-2026-001",
        "name": "Aurora Live",
        "description": "An evening of orchestral electronic music.",
        "venue": "Phoenix Arena",
        "category": "concert",
        "event_datetime": future_datetime(days=30).isoformat(),
        "ticket_price": "25.50",
        "total_seats": 100,
    }
    payload.update(overrides)
    return payload


def create_event(client: TestClient, token: str, **overrides: Any) -> Any:
    return client.post("/api/events", json=event_payload(**overrides), headers=auth_headers(token))


def create_event_ok(client: TestClient, token: str, **overrides: Any) -> dict[str, Any]:
    """Create an event and return its representation, failing the test on any error."""
    response = create_event(client, token, **overrides)
    assert response.status_code == 201, response.text
    return response.json()


# ------------------------------------------------------------------------------ bookings


class _Missing:
    """Sentinel for "omit this field from the payload"."""


MISSING = _Missing()


def book(client: TestClient, token: str, event_id: int, tickets: Any = 1) -> Any:
    payload = {} if tickets is MISSING else {"tickets": tickets}
    return client.post(f"/api/events/{event_id}/book", json=payload, headers=auth_headers(token))


def add_seats(client: TestClient, token: str, event_id: int, seats: Any = 10) -> Any:
    payload = {} if seats is MISSING else {"seats": seats}
    return client.post(
        f"/api/events/{event_id}/add-seats", json=payload, headers=auth_headers(token)
    )


def make_booking(
    db_session: Session,
    *,
    user: User,
    event: Event,
    tickets: int = 2,
    reference: str = "SW-TEST0001",
) -> Booking:
    """Insert a confirmed booking directly, for setup that does not need the booking API."""
    price = event.ticket_price
    booking = Booking(
        booking_reference=reference,
        user_id=user.id,
        event_id=event.id,
        tickets=tickets,
        ticket_price_at_booking=price,
        total_price=Decimal(price) * tickets,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)
    return booking
