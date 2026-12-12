"""Event management: admin CRUD, unique event codes and access control.

Rule 1 (unique event code) is the graded part here: creating with a duplicate must fail,
updating to another event's code must fail, and an update that *keeps* the event's own code
must succeed.
"""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.models import Event, User
from tests.helpers import (
    assert_error,
    auth_headers,
    create_event,
    event_payload,
    make_booking,
    past_datetime,
)

MISSING = object()


# ------------------------------------------------------------------------------- creation


def test_admin_can_create_event(client, admin_token) -> None:
    response = create_event(client, admin_token)

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["event_code"] == "SW-2026-001"
    assert body["name"] == "Aurora Live"
    assert body["venue"] == "Phoenix Arena"
    assert body["category"] == "concert"
    assert body["total_seats"] == 100
    assert body["available_seats"] == 100
    assert body["seats_booked"] == 0
    assert body["ticket_price"] == "25.50"
    assert body["image_url"] is None
    assert body["created_at"]


def test_create_requires_authentication(client) -> None:
    response = client.post("/api/events", json=event_payload())

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_normal_user_cannot_create_event(client, user_token) -> None:
    response = create_event(client, user_token)

    assert_error(response, status=403, code="FORBIDDEN")


def test_duplicate_event_code_is_rejected(client, admin_token) -> None:
    assert create_event(client, admin_token).status_code == 201

    response = create_event(client, admin_token, event_code="SW-2026-001", name="Another Event")

    assert_error(response, status=409, code="EVENT_CODE_ALREADY_EXISTS")


def test_duplicate_event_code_check_is_case_insensitive(client, admin_token) -> None:
    assert create_event(client, admin_token).status_code == 201

    response = create_event(client, admin_token, event_code="sw-2026-001", name="Another Event")

    assert_error(response, status=409, code="EVENT_CODE_ALREADY_EXISTS")


def test_event_code_is_normalised_to_uppercase(client, admin_token) -> None:
    response = create_event(client, admin_token, event_code="sw-2026-042")

    assert response.status_code == 201, response.text
    assert response.json()["event_code"] == "SW-2026-042"


def test_create_ignores_available_seats_supplied_by_the_client(client, admin_token) -> None:
    """Inventory always starts full; a client cannot pre-consume seats."""
    response = create_event(client, admin_token, available_seats=5)

    assert response.status_code == 201, response.text
    assert response.json()["available_seats"] == 100


def test_create_allows_a_past_event_date_for_backfilling(client, admin_token) -> None:
    """Rule 3 is enforced at booking time; administrators may still record past events."""
    response = create_event(client, admin_token, event_datetime=past_datetime(days=3).isoformat())

    assert response.status_code == 201, response.text


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("name", MISSING),
        ("event_code", MISSING),
        ("venue", MISSING),
        ("event_datetime", MISSING),
        ("name", "A"),
        ("total_seats", 0),
        ("total_seats", -5),
        ("total_seats", 2.5),
        ("ticket_price", "-1.00"),
        ("ticket_price", "25.505"),
        ("category", "opera"),
        ("event_code", "ab"),
        ("event_code", "SW 2026"),
        ("event_datetime", "2030-01-01T18:00:00"),
    ],
)
def test_create_rejects_invalid_payload(client, admin_token, field, value) -> None:
    payload = event_payload()
    if value is MISSING:
        payload.pop(field)
    else:
        payload[field] = value

    response = client.post("/api/events", json=payload, headers=auth_headers(admin_token))

    assert_error(response, status=422, code="VALIDATION_ERROR")


# --------------------------------------------------------------------------------- detail


def test_event_detail_is_public(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.get(f"/api/events/{created['id']}")

    assert response.status_code == 200, response.text
    assert response.json()["event_code"] == "SW-2026-001"


def test_unknown_event_returns_404(client, admin_token) -> None:
    created = create_event(client, admin_token).json()
    assert client.get(f"/api/events/{created['id']}").status_code == 200

    response = client.get("/api/events/999999")

    assert_error(response, status=404, code="NOT_FOUND")


# --------------------------------------------------------------------------------- update


def test_admin_can_update_event(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.put(
        f"/api/events/{created['id']}",
        json=event_payload(name="Aurora Live — Encore", ticket_price="30.00"),
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["name"] == "Aurora Live — Encore"
    assert body["ticket_price"] == "30.00"
    assert body["event_code"] == "SW-2026-001"


def test_update_may_keep_the_events_own_event_code(client, admin_token) -> None:
    """Rule 1: keeping your own code is not a duplicate."""
    created = create_event(client, admin_token).json()

    response = client.put(
        f"/api/events/{created['id']}",
        json=event_payload(event_code="SW-2026-001", name="Renamed Event"),
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 200, response.text
    assert response.json()["name"] == "Renamed Event"


def test_update_cannot_take_another_events_code(client, admin_token) -> None:
    create_event(client, admin_token, event_code="SW-2026-001")
    second = create_event(client, admin_token, event_code="SW-2026-002", name="Second").json()

    response = client.put(
        f"/api/events/{second['id']}",
        json=event_payload(event_code="SW-2026-001"),
        headers=auth_headers(admin_token),
    )

    assert_error(response, status=409, code="EVENT_CODE_ALREADY_EXISTS")


def test_update_does_not_require_the_seat_fields(client, admin_token) -> None:
    """Inventory has its own endpoint, so a PUT body without seat fields must be accepted."""
    created = create_event(client, admin_token).json()
    payload = event_payload(name="Renamed Event")
    payload.pop("total_seats")

    response = client.put(
        f"/api/events/{created['id']}",
        json=payload,
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 200, response.text
    assert response.json()["total_seats"] == 100


def test_update_cannot_change_seat_inventory(client, admin_token, db_session) -> None:
    """Inventory has its own audited endpoint; PUT must not be able to break the invariant."""
    created = create_event(client, admin_token).json()

    response = client.put(
        f"/api/events/{created['id']}",
        json=event_payload(total_seats=5, available_seats=5),
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 200, response.text
    assert response.json()["total_seats"] == 100
    assert response.json()["available_seats"] == 100

    stored = db_session.get(Event, created["id"])
    db_session.expire_all()
    assert stored.total_seats == 100
    assert stored.available_seats == 100


def test_update_requires_authentication(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.put(f"/api/events/{created['id']}", json=event_payload())

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_normal_user_cannot_update_event(client, admin_token, user_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.put(
        f"/api/events/{created['id']}",
        json=event_payload(name="Hijacked"),
        headers=auth_headers(user_token),
    )

    assert_error(response, status=403, code="FORBIDDEN")


def test_update_unknown_event_returns_404(client, admin_token) -> None:
    created = create_event(client, admin_token)
    assert created.status_code == 201, created.text

    response = client.put(
        "/api/events/999999", json=event_payload(), headers=auth_headers(admin_token)
    )

    assert_error(response, status=404, code="NOT_FOUND")


def test_update_rejects_invalid_payload(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.put(
        f"/api/events/{created['id']}",
        json=event_payload(category="opera"),
        headers=auth_headers(admin_token),
    )

    assert_error(response, status=422, code="VALIDATION_ERROR")


# --------------------------------------------------------------------------------- delete


def test_admin_can_delete_event(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.delete(f"/api/events/{created['id']}", headers=auth_headers(admin_token))

    assert response.status_code == 204, response.text
    assert client.get(f"/api/events/{created['id']}").status_code == 404


def test_delete_requires_authentication(client, admin_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.delete(f"/api/events/{created['id']}")

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_normal_user_cannot_delete_event(client, admin_token, user_token) -> None:
    created = create_event(client, admin_token).json()

    response = client.delete(f"/api/events/{created['id']}", headers=auth_headers(user_token))

    assert_error(response, status=403, code="FORBIDDEN")


def test_delete_unknown_event_returns_404(client, admin_token) -> None:
    created = create_event(client, admin_token)
    assert created.status_code == 201, created.text

    response = client.delete("/api/events/999999", headers=auth_headers(admin_token))

    assert_error(response, status=404, code="NOT_FOUND")


def test_delete_event_with_bookings_is_refused(client, admin_token, db_session) -> None:
    """Booking history is audit data: deleting an event would destroy it."""
    created = create_event(client, admin_token).json()

    event = db_session.get(Event, created["id"])
    buyer = db_session.scalar(select(User).where(User.email == "admin@example.com"))
    make_booking(db_session, user=buyer, event=event, tickets=2)

    response = client.delete(f"/api/events/{created['id']}", headers=auth_headers(admin_token))

    assert_error(response, status=409, code="EVENT_HAS_BOOKINGS")
    assert client.get(f"/api/events/{created['id']}").status_code == 200


# ---------------------------------------------------------------------------------- listing


def test_event_listing_is_public_and_paginated(client, admin_token) -> None:
    assert create_event(client, admin_token).status_code == 201

    response = client.get("/api/events")

    assert response.status_code == 200, response.text
    body = response.json()
    assert {"items", "total", "page", "page_size"} <= set(body)
    assert body["total"] == 1
    assert len(body["items"]) == 1
    assert body["page"] == 1


def test_event_listing_excludes_events_that_have_already_started(client, admin_token) -> None:
    create_event(
        client,
        admin_token,
        event_code="SW-PAST-001",
        event_datetime=past_datetime(days=1).isoformat(),
    )
    create_event(
        client,
        admin_token,
        event_code="SW-FUTURE-001",
        event_datetime=(datetime.now(UTC) + timedelta(days=10)).isoformat(),
    )

    response = client.get("/api/events")

    assert response.status_code == 200, response.text
    codes = [item["event_code"] for item in response.json()["items"]]
    assert codes == ["SW-FUTURE-001"]
    assert response.json()["total"] == 1
