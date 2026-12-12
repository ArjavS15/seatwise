"""Booking rules (2, 3, 4 and 6): quantities, past events, price snapshot and add seats.

These tests drive POST /api/events/{id}/book, POST /api/events/{id}/add-seats and
GET /api/bookings/me. Concurrency (Rule 7) has its own suite.
"""

from datetime import UTC, datetime, timedelta

import pytest

from app.models import Booking, BookingStatus
from tests.helpers import (
    BOOKING_REFERENCE_PATTERN,
    MISSING,
    add_seats,
    assert_error,
    book,
    create_event_ok,
    event_payload,
    future_datetime,
    past_datetime,
    register_and_login,
)


def available_seats(client, event_id: int) -> int:
    response = client.get(f"/api/events/{event_id}")
    assert response.status_code == 200, response.text
    return response.json()["available_seats"]


def confirmed_booking_count(db_session) -> int:
    from sqlalchemy import func, select

    return (
        db_session.scalar(
            select(func.count()).select_from(Booking).where(Booking.status == BookingStatus.CONFIRMED)
        )
        or 0
    )


# ------------------------------------------------------------------------ successful booking


def test_user_can_book_tickets(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, ticket_price="25.50", total_seats=100)

    response = book(client, user_token, event["id"], tickets=2)

    assert response.status_code == 201, response.text
    body = response.json()
    assert BOOKING_REFERENCE_PATTERN.match(body["booking_reference"]), body["booking_reference"]
    assert body["tickets"] == 2
    assert body["ticket_price_at_booking"] == "25.50"
    assert body["total_price"] == "51.00"
    assert body["status"] == "CONFIRMED"
    assert body["cancelled_at"] is None
    assert body["booking_datetime"]
    assert body["event"]["id"] == event["id"]
    assert body["event"]["event_code"] == event["event_code"]
    assert body["event"]["name"] == event["name"]


@pytest.mark.parametrize(("tickets", "expected_total"), [(1, "25.50"), (2, "51.00"), (5, "127.50")])
def test_booking_total_is_price_times_tickets(
    client, admin_token, user_token, tickets, expected_total
) -> None:
    event = create_event_ok(client, admin_token, ticket_price="25.50", total_seats=100)

    response = book(client, user_token, event["id"], tickets=tickets)

    assert response.status_code == 201, response.text
    assert response.json()["total_price"] == expected_total


def test_booking_decrements_available_seats(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)

    book(client, user_token, event["id"], tickets=3)

    assert available_seats(client, event["id"]) == 7


def test_booking_datetime_comes_from_the_clock(
    client, admin_token, user_token, freeze_time
) -> None:
    freeze_time(datetime(2030, 6, 1, 12, 0, tzinfo=UTC))
    event = create_event_ok(client, admin_token, event_datetime="2030-07-01T18:00:00+00:00")

    response = book(client, user_token, event["id"])

    assert response.status_code == 201, response.text
    assert response.json()["booking_datetime"].startswith("2030-06-01T12:00:00")


def test_booking_references_are_unique(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)

    first = book(client, user_token, event["id"]).json()["booking_reference"]
    second = book(client, user_token, event["id"]).json()["booking_reference"]

    assert first != second


def test_price_snapshot_survives_a_later_price_change(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, ticket_price="25.50", total_seats=10)
    booking = book(client, user_token, event["id"], tickets=2).json()

    update = client.put(
        f"/api/events/{event['id']}",
        json=event_payload(event_code=event["event_code"], ticket_price="99.00"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert update.status_code == 200, update.text

    bookings = client.get(
        "/api/bookings/me", headers={"Authorization": f"Bearer {user_token}"}
    ).json()["items"]
    assert len(bookings) == 1
    assert bookings[0]["booking_reference"] == booking["booking_reference"]
    assert bookings[0]["ticket_price_at_booking"] == "25.50"
    assert bookings[0]["total_price"] == "51.00"


# ------------------------------------------------------------------ Rule 2: ticket quantity


@pytest.mark.parametrize("tickets", [0, -1, 1.5, "2", None, MISSING])
def test_invalid_ticket_quantities_are_rejected(
    client, admin_token, user_token, db_session, tickets
) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)

    response = book(client, user_token, event["id"], tickets=tickets)

    assert_error(response, status=422, code="VALIDATION_ERROR")
    assert available_seats(client, event["id"]) == 10
    assert confirmed_booking_count(db_session) == 0


def test_booking_more_than_available_seats_is_rejected(
    client, admin_token, user_token, db_session
) -> None:
    event = create_event_ok(client, admin_token, total_seats=3)

    response = book(client, user_token, event["id"], tickets=4)

    error = assert_error(response, status=409, code="INSUFFICIENT_SEATS")
    assert error["details"]["available_seats"] == 3
    assert available_seats(client, event["id"]) == 3
    assert confirmed_booking_count(db_session) == 0


def test_booking_exactly_the_remaining_seats_is_allowed(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, total_seats=3)

    response = book(client, user_token, event["id"], tickets=3)

    assert response.status_code == 201, response.text
    assert available_seats(client, event["id"]) == 0


def test_sold_out_event_cannot_be_booked(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=1)
    assert book(client, user_token, event["id"], tickets=1).status_code == 201

    response = book(client, user_token, event["id"], tickets=1)

    assert_error(response, status=409, code="INSUFFICIENT_SEATS")


# ----------------------------------------------------------------------- Rule 3: past events


def test_booking_an_event_that_already_started_is_rejected(
    client, admin_token, user_token, db_session
) -> None:
    event = create_event_ok(
        client, admin_token, event_datetime=past_datetime(days=1).isoformat()
    )

    response = book(client, user_token, event["id"])

    assert_error(response, status=400, code="EVENT_ALREADY_STARTED")
    assert available_seats(client, event["id"]) == 100
    assert confirmed_booking_count(db_session) == 0


def test_booking_at_the_exact_start_instant_is_rejected(
    client, admin_token, user_token, freeze_time
) -> None:
    moment = datetime(2030, 6, 1, 12, 0, tzinfo=UTC)
    freeze_time(moment)
    event = create_event_ok(client, admin_token, event_datetime=moment.isoformat())

    response = book(client, user_token, event["id"])

    assert_error(response, status=400, code="EVENT_ALREADY_STARTED")


def test_booking_one_second_before_start_is_allowed(
    client, admin_token, user_token, freeze_time
) -> None:
    moment = datetime(2030, 6, 1, 12, 0, tzinfo=UTC)
    freeze_time(moment)
    starts_at = moment + timedelta(seconds=1)
    event = create_event_ok(client, admin_token, event_datetime=starts_at.isoformat())

    response = book(client, user_token, event["id"])

    assert response.status_code == 201, response.text


# ------------------------------------------------------------------------- booking auth/404


def test_booking_requires_authentication(client, admin_token) -> None:
    event = create_event_ok(client, admin_token)

    response = client.post(f"/api/events/{event['id']}/book", json={"tickets": 1})

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_booking_an_unknown_event_returns_404(client, admin_token, user_token) -> None:
    # Control: the route must work for a real event, otherwise a framework 404 counts
    # as a pass for the wrong reason.
    event = create_event_ok(client, admin_token, total_seats=5)
    assert book(client, user_token, event["id"]).status_code == 201

    response = book(client, user_token, 999999)

    assert_error(response, status=404, code="NOT_FOUND")


# --------------------------------------------------------------------- Rule 6: add seats


def test_admin_can_add_seats(client, admin_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=100)

    response = add_seats(client, admin_token, event["id"], seats=50)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_seats"] == 150
    assert body["available_seats"] == 150


def test_adding_seats_after_bookings_keeps_inventory_consistent(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, total_seats=100)
    assert book(client, user_token, event["id"], tickets=2).status_code == 201

    response = add_seats(client, admin_token, event["id"], seats=10)

    assert response.status_code == 200, response.text
    assert response.json()["total_seats"] == 110
    assert response.json()["available_seats"] == 108


def test_adding_seats_can_make_a_sold_out_event_bookable_again(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, total_seats=2)
    assert book(client, user_token, event["id"], tickets=2).status_code == 201
    assert book(client, user_token, event["id"], tickets=3).status_code == 409

    assert add_seats(client, admin_token, event["id"], seats=10).status_code == 200

    response = book(client, user_token, event["id"], tickets=3)
    assert response.status_code == 201, response.text


def test_only_admins_can_add_seats(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=100)

    response = add_seats(client, user_token, event["id"], seats=50)

    assert_error(response, status=403, code="FORBIDDEN")
    assert available_seats(client, event["id"]) == 100


def test_adding_seats_requires_authentication(client, admin_token) -> None:
    event = create_event_ok(client, admin_token)

    response = client.post(f"/api/events/{event['id']}/add-seats", json={"seats": 10})

    assert_error(response, status=401, code="TOKEN_MISSING")


@pytest.mark.parametrize("seats", [0, -5, 2.5, "ten", None, MISSING])
def test_invalid_seat_quantities_are_rejected(client, admin_token, seats) -> None:
    event = create_event_ok(client, admin_token, total_seats=100)

    response = add_seats(client, admin_token, event["id"], seats=seats)

    assert_error(response, status=422, code="VALIDATION_ERROR")
    assert available_seats(client, event["id"]) == 100


def test_adding_seats_to_an_unknown_event_returns_404(client, admin_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=5)
    assert add_seats(client, admin_token, event["id"], seats=1).status_code == 200

    response = add_seats(client, admin_token, 999999, seats=10)

    assert_error(response, status=404, code="NOT_FOUND")


# ------------------------------------------------------------------------ my bookings


def test_my_bookings_contains_only_the_callers_bookings(client, admin_token, user_token) -> None:
    other_token = register_and_login(client, email="other@example.com")
    event = create_event_ok(client, admin_token, total_seats=10)

    mine = book(client, user_token, event["id"]).json()["booking_reference"]
    theirs = book(client, other_token, event["id"]).json()["booking_reference"]

    response = client.get(
        "/api/bookings/me", headers={"Authorization": f"Bearer {user_token}"}
    )

    assert response.status_code == 200, response.text
    references = [item["booking_reference"] for item in response.json()["items"]]
    assert references == [mine]
    assert theirs not in references


def test_my_bookings_requires_authentication(client) -> None:
    response = client.get("/api/bookings/me")

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_my_bookings_is_paginated_and_newest_first(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10)
    first = book(client, user_token, event["id"]).json()["booking_reference"]
    second = book(client, user_token, event["id"]).json()["booking_reference"]

    response = client.get(
        "/api/bookings/me", headers={"Authorization": f"Bearer {user_token}"}
    )

    body = response.json()
    assert {"items", "total", "page", "page_size"} <= set(body)
    assert body["total"] == 2
    assert [item["booking_reference"] for item in body["items"]] == [second, first]

    paged = client.get(
        "/api/bookings/me",
        params={"page": 2, "page_size": 1},
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert paged.json()["page"] == 2
    assert len(paged.json()["items"]) == 1


def test_my_bookings_exposes_event_details_for_display(client, admin_token, user_token) -> None:
    event = create_event_ok(client, admin_token, total_seats=10, ticket_price="12.34")
    book(client, user_token, event["id"], tickets=2)

    booking = client.get(
        "/api/bookings/me", headers={"Authorization": f"Bearer {user_token}"}
    ).json()["items"][0]

    assert booking["event"]["name"] == event["name"]
    assert booking["event"]["venue"] == event["venue"]
    assert booking["event"]["event_datetime"] == event["event_datetime"]
    assert booking["tickets"] == 2
    assert booking["total_price"] == "24.68"
