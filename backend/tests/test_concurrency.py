"""Rule 7: simultaneous bookings must never oversell an event.

These tests bypass HTTP on purpose. Starlette's TestClient funnels requests through one
event loop portal, which can hide the interleaving we need to observe; here every worker
thread owns its own database session, so the test exercises the real database locking.

A barrier releases all workers at the same instant, which is what makes the race
reproducible rather than accidental.
"""

import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.core.errors import AppError
from app.models import Booking, BookingStatus, Event, User
from app.services.booking_service import BookingService
from tests.helpers import book, create_event_ok, register, register_and_login

ROUNDS = 3


def race(session_factory, event_id: int, user_ids: list[int], tickets: int = 1):
    """Run one booking attempt per user, all released by a barrier."""
    barrier = threading.Barrier(len(user_ids))
    now = datetime.now(UTC)

    def attempt(user_id: int):
        barrier.wait(timeout=10)
        session = session_factory()
        try:
            user = session.get(User, user_id)
            service = BookingService(session)
            try:
                booking = service.book(
                    event_id=event_id, user=user, tickets=tickets, now=now
                )
                return ("booked", booking.booking_reference)
            except AppError as error:
                session.rollback()
                return ("rejected", error.code)
            except Exception as error:  # noqa: BLE001 - a race can surface as a DB error
                session.rollback()
                return ("error", type(error).__name__)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=len(user_ids)) as pool:
        futures = [pool.submit(attempt, user_id) for user_id in user_ids]
        return [future.result(timeout=30) for future in futures]


def new_users(client, count: int) -> list[int]:
    """Register ``count`` users and return their ids."""
    ids: list[int] = []
    for index in range(count):
        response = register(
            client, email=f"racer{index}@example.com", full_name=f"Racer {index}"
        )
        assert response.status_code == 201, response.text
        ids.append(response.json()["user"]["id"])
    return ids


@pytest.mark.concurrency
def test_simultaneous_requests_cannot_oversell_the_last_seat(
    client, admin_token, session_factory
) -> None:
    user_ids = new_users(client, 4)

    for round_number in range(ROUNDS):
        event = create_event_ok(
            client, admin_token, event_code=f"RACE-{round_number:03d}", total_seats=1
        )

        results = race(session_factory, event["id"], user_ids)

        booked = [result for result in results if result[0] == "booked"]
        rejected = [result for result in results if result[0] == "rejected"]

        assert len(booked) == 1, f"round {round_number}: oversold {results}"
        assert len(rejected) == 3, f"round {round_number}: unexpected outcomes {results}"
        assert all(code == "INSUFFICIENT_SEATS" for _, code in rejected), results

        with session_factory() as session:
            stored = session.get(Event, event["id"])
            confirmed = session.scalar(
                select(func.count())
                .select_from(Booking)
                .where(
                    Booking.event_id == event["id"],
                    Booking.status == BookingStatus.CONFIRMED,
                )
            )
            assert stored.available_seats == 0
            assert confirmed == 1


@pytest.mark.concurrency
def test_contention_with_multiple_seats_never_goes_negative(
    client, admin_token, session_factory
) -> None:
    user_ids = new_users(client, 3)
    event = create_event_ok(client, admin_token, event_code="RACE-MULTI", total_seats=5)

    results = race(session_factory, event["id"], user_ids, tickets=2)

    booked = [result for result in results if result[0] == "booked"]
    rejected = [result for result in results if result[0] == "rejected"]

    # Two pairs fit into five seats; the third must be refused.
    assert len(booked) <= 2, results
    assert all(code == "INSUFFICIENT_SEATS" for _, code in rejected), results

    with session_factory() as session:
        stored = session.get(Event, event["id"])
        confirmed = session.scalar(
            select(func.count())
            .select_from(Booking)
            .where(
                Booking.event_id == event["id"],
                Booking.status == BookingStatus.CONFIRMED,
            )
        )
        assert stored.available_seats == 5 - (2 * len(booked))
        assert stored.available_seats >= 0
        assert confirmed == len(booked)


@pytest.mark.concurrency
def test_parallel_bookings_on_ample_inventory_all_succeed(
    client, admin_token, session_factory
) -> None:
    """Locking must serialise writers, not reject them."""
    user_ids = new_users(client, 8)
    event = create_event_ok(client, admin_token, event_code="RACE-AMPLE", total_seats=100)

    results = race(session_factory, event["id"], user_ids)

    assert all(result[0] == "booked" for result in results), results
    with session_factory() as session:
        assert session.get(Event, event["id"]).available_seats == 92


@pytest.mark.concurrency
def test_simultaneous_cancellations_restore_seats_only_once(
    client, admin_token, session_factory
) -> None:
    user_token = register_and_login(client, email="cancel.racer@example.com")
    event = create_event_ok(client, admin_token, event_code="RACE-CANCEL", total_seats=10)
    booking = book(client, user_token, event["id"], tickets=3).json()

    user_id = client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {user_token}"}
    ).json()["id"]

    barrier = threading.Barrier(2)
    now = datetime.now(UTC)

    def attempt():
        barrier.wait(timeout=10)
        session = session_factory()
        try:
            user = session.get(User, user_id)
            try:
                BookingService(session).cancel(booking_id=booking["id"], user=user, now=now)
                return ("cancelled", None)
            except AppError as error:
                session.rollback()
                return ("rejected", error.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(attempt) for _ in range(2)]
        results = [future.result(timeout=30) for future in futures]

    outcomes = sorted(result[0] for result in results)
    assert outcomes == ["cancelled", "rejected"], results
    assert results[0][1] == "BOOKING_ALREADY_CANCELLED" or results[1][1] == (
        "BOOKING_ALREADY_CANCELLED"
    )

    assert client.get(f"/api/events/{event['id']}").json()["available_seats"] == 10
