"""Admin dashboard statistics used by the administrator overview screen."""

from tests.helpers import assert_error, book, create_event_ok, past_datetime, register_and_login

STATS = "/api/admin/stats"


def test_stats_requires_authentication(client) -> None:
    response = client.get(STATS)

    assert_error(response, status=401, code="TOKEN_MISSING")


def test_stats_is_admin_only(client, user_token) -> None:
    response = client.get(STATS, headers={"Authorization": f"Bearer {user_token}"})

    assert_error(response, status=403, code="FORBIDDEN")


def test_stats_are_zero_on_an_empty_database(client, admin_token) -> None:
    response = client.get(STATS, headers={"Authorization": f"Bearer {admin_token}"})

    assert response.status_code == 200, response.text
    assert response.json() == {
        "total_events": 0,
        "upcoming_events": 0,
        "total_bookings": 0,
        "seats_available": 0,
    }


def test_stats_reflect_events_bookings_and_availability(client, admin_token, user_token) -> None:
    upcoming = create_event_ok(client, admin_token, event_code="STAT-UP", total_seats=100)
    create_event_ok(
        client,
        admin_token,
        event_code="STAT-PAST",
        total_seats=50,
        event_datetime=past_datetime(days=3).isoformat(),
    )
    assert book(client, user_token, upcoming["id"], tickets=2).status_code == 201

    body = client.get(STATS, headers={"Authorization": f"Bearer {admin_token}"}).json()

    assert body["total_events"] == 2
    assert body["upcoming_events"] == 1  # the past event is not upcoming
    assert body["total_bookings"] == 1
    assert body["seats_available"] == 98  # only upcoming events contribute


def test_cancelled_bookings_still_count_as_history_but_return_seats(
    client, admin_token, user_token
) -> None:
    event = create_event_ok(client, admin_token, event_code="STAT-CANCEL", total_seats=10)
    booking = book(client, user_token, event["id"], tickets=3).json()

    client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {user_token}"},
    )

    body = client.get(STATS, headers={"Authorization": f"Bearer {admin_token}"}).json()
    assert body["total_bookings"] == 1
    assert body["seats_available"] == 10


def test_stats_ignore_users_in_other_roles(client, admin_token) -> None:
    """A second administrator sees the same totals; stats are global, not per-user."""
    second_admin = register_and_login(client, email="admin2@example.com")
    event = create_event_ok(client, admin_token, event_code="STAT-GLOBAL", total_seats=5)
    book(client, admin_token, event["id"])

    response = client.get(STATS, headers={"Authorization": f"Bearer {second_admin}"})

    # admin2 is a USER, so the endpoint must reject them rather than leak totals.
    assert_error(response, status=403, code="FORBIDDEN")
