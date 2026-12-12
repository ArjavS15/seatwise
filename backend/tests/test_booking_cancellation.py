"""Cancellation rules (Rule 5) and inventory restoration.

Only the booking's owner may cancel, only while the event has not started, only once, and
the seats must return to inventory exactly once.
"""

from datetime import UTC, datetime

import pytest
from sqlalchemy import select

from app.models import Booking, User
from app.services.booking_service import BookingService
from tests.helpers import (
    add_seats,
    assert_error,
    book,
    create_event_ok,
    register_and_login,
)


def cancel(client, token: str, booking_id: int):
    return client.post(
        f"/api/bookings/{booking_id}/cancel", headers={"Authorization": f"Bearer {token}"}
    )


def available_seats(client, event_id: int) -> int:
    return client.get(f"/api/events/{event_id}").json()["available_seats"]


def my_bookings(client, token: str) -> list[dict]:
    response = client.get(
        "/api/bookings/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200, response.text
    return response.json()["items"]


# ------------------------------------------------------------------------------ the happy path


def test_owner_can_cancel_a_booking(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"], tickets=2).json()
    assert available_seats(client, event["id"]) == 8

    response = cancel(client, user_token, booking["id"])

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "CANCELLED"
    assert body["cancelled_at"] is not None
    assert body["booking_reference"] == booking["booking_reference"]
    assert available_seats(client, event["id"]) == 10


def test_cancelled_booking_remains_visible_in_my_bookings(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()

    cancel(client, user_token, booking["id"])

    bookings = my_bookings(client, user_token)
    assert len(bookings) == 1
    assert bookings[0]["booking_reference"] == booking["booking_reference"]
    assert bookings[0]["status"] == "CANCELLED"


def test_cancelled_seats_can_be_booked_again(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=1)
    booking = book(client, user_token, event["id"]).json()
    assert book(client, user_token, event["id"]).status_code == 409

    cancel(client, user_token, booking["id"])

    assert book(client, user_token, event["id"]).status_code == 201


# --------------------------------------------------------------------------------- refusals


def test_another_user_cannot_cancel_the_booking(client, admin_token, user_token) -> None:
    intruder_token = register_and_login(client, email="intruder@example.com")
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()

    response = cancel(client, intruder_token, booking["id"])

    assert_error(response, status=403, code="FORBIDDEN")
    assert available_seats(client, event["id"]) == 9
    assert my_bookings(client, user_token)[0]["status"] == "CONFIRMED"


def test_admin_cannot_cancel_someone_elses_booking(client, admin_token, user_token) -> None:
    """Ownership is not a privilege: even an administrator may not cancel for a user."""
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()

    response = cancel(client, admin_token, booking["id"])

    assert_error(response, status=403, code="FORBIDDEN")
    assert available_seats(client, event["id"]) == 9


def test_unknown_booking_returns_404(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()
    assert cancel(client, user_token, booking["id"]).status_code == 200

    response = cancel(client, user_token, 999999)

    assert_error(response, status=404, code="NOT_FOUND")


def test_a_booking_cannot_be_cancelled_twice(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"], tickets=2).json()
    assert cancel(client, user_token, booking["id"]).status_code == 200

    response = cancel(client, user_token, booking["id"])

    assert_error(response, status=409, code="BOOKING_ALREADY_CANCELLED")
    # The seats must not be returned a second time.
    assert available_seats(client, event["id"]) == 10


def test_booking_cannot_be_cancelled_after_the_event_started(
    client, admin_token, user_token, freeze_time
) -> None:
    freeze_time(datetime(2030, 6, 1, 12, 0, tzinfo=UTC))
    event = create_event_ok(client, admin_token, event_datetime="2030-07-01T18:00:00+00:00")
    booking = book(client, user_token, event["id"]).json()
    assert available_seats(client, event["id"]) == 99

    freeze_time(datetime(2030, 7, 2, 12, 0, tzinfo=UTC))
    response = cancel(client, user_token, booking["id"])

    assert_error(response, status=400, code="EVENT_ALREADY_STARTED")
    assert available_seats(client, event["id"]) == 99
    assert my_bookings(client, user_token)[0]["status"] == "CONFIRMED"


def test_cancellation_requires_authentication(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()

    response = client.post(f"/api/bookings/{booking['id']}/cancel")

    assert_error(response, status=401, code="TOKEN_MISSING")


# ------------------------------------------------------------------------------------ atomicity


def test_cancellation_that_fails_midway_changes_nothing(
    client, admin_token, user_token, session_factory, monkeypatch
) -> None:
    """If inventory restoration fails, the booking must stay CONFIRMED."""
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"], tickets=1).json()

    me = client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {user_token}"}
    ).json()

    def explode(*args, **kwargs):
        raise RuntimeError("simulated failure while restoring seats")

    with session_factory() as session:
        user = session.get(User, me["id"])
        service = BookingService(session)
        monkeypatch.setattr(BookingService, "_release_seats", explode)

        with pytest.raises(RuntimeError):
            service.cancel(booking_id=booking["id"], user=user, now=datetime.now(UTC))

        session.rollback()

    # Nothing was committed: the booking is still confirmed and the seat is still sold.
    stored = my_bookings(client, user_token)[0]
    assert stored["status"] == "CONFIRMED"
    assert stored["cancelled_at"] is None
    assert available_seats(client, event["id"]) == 9


def test_cancellation_restores_the_exact_number_of_tickets(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    first = book(client, user_token, event["id"], tickets=3).json()
    book(client, user_token, event["id"], tickets=2)
    assert available_seats(client, event["id"]) == 5

    assert cancel(client, user_token, first["id"]).status_code == 200

    assert available_seats(client, event["id"]) == 8


def test_persisted_booking_row_matches_the_cancellation_response(
    client, admin_token, user_token, db_session
) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"]).json()

    cancel(client, user_token, booking["id"])

    stored = db_session.scalar(select(Booking).where(Booking.id == booking["id"]))
    db_session.refresh(stored)
    assert stored.status.value == "CANCELLED"
    assert stored.cancelled_at is not None


def test_adding_seats_after_a_cancellation_keeps_inventory_consistent(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    booking = book(client, user_token, event["id"], tickets=4).json()
    cancel(client, user_token, booking["id"])
    assert available_seats(client, event["id"]) == 10

    response = add_seats(client, admin_token, event["id"], seats=5)

    assert response.json()["total_seats"] == 15
    assert response.json()["available_seats"] == 15
