"""Event discovery: listing, search and filters.

The filter contract is additive: every supplied filter must hold (AND), every omitted
filter must not restrict the result, and "no matches" is an empty page rather than a 404.
"""

import pytest

from tests.helpers import (
    assert_error,
    create_event,
    future_datetime,
    past_datetime,
)

SEARCH = "/api/events/search"


def seed_catalogue(client, admin_token) -> dict[str, int]:
    """A small, deliberately varied catalogue: categories, venues, dates and prices."""
    specs = [
        {
            "event_code": "EVT-001",
            "name": "Aurora Live",
            "venue": "Phoenix Arena",
            "category": "concert",
            "event_datetime": future_datetime(days=10).isoformat(),
            "ticket_price": "50.00",
        },
        {
            "event_code": "EVT-002",
            "name": "Midnight Jazz",
            "venue": "Blue Hall",
            "category": "concert",
            "event_datetime": future_datetime(days=20).isoformat(),
            "ticket_price": "30.00",
        },
        {
            "event_code": "EVT-003",
            "name": "City Marathon",
            "venue": "Phoenix Stadium",
            "category": "sports",
            "event_datetime": future_datetime(days=30).isoformat(),
            "ticket_price": "15.00",
        },
        {
            "event_code": "EVT-004",
            "name": "Past Gala",
            "venue": "Old Theatre",
            "category": "theatre",
            "event_datetime": past_datetime(days=5).isoformat(),
            "ticket_price": "80.00",
        },
    ]

    ids: dict[str, int] = {}
    for spec in specs:
        response = create_event(client, admin_token, **spec)
        assert response.status_code == 201, response.text
        ids[spec["event_code"]] = response.json()["id"]
    return ids


def search(client, **params):
    return client.get(SEARCH, params=params)


def codes(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [item["event_code"] for item in response.json()["items"]]


# ------------------------------------------------------------------------------ routing


def test_search_route_is_not_captured_as_an_event_id(client) -> None:
    """`/search` must be declared before `/{event_id}`."""
    response = client.get(SEARCH)

    assert response.status_code == 200, response.text
    assert response.json()["items"] == []


def test_search_is_public(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    response = client.get(SEARCH)

    assert response.status_code == 200, response.text
    assert response.json()["total"] == 3  # the past event is excluded by default


# ------------------------------------------------------------------------------ filters


def test_search_by_name_is_partial_and_case_insensitive(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, name="aurora")) == ["EVT-001"]
    assert codes(search(client, name="JAZZ")) == ["EVT-002"]
    assert codes(search(client, name="a")) == ["EVT-001", "EVT-002", "EVT-003"]


def test_search_by_venue(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, venue="phoenix")) == ["EVT-001", "EVT-003"]
    assert codes(search(client, venue="Blue")) == ["EVT-002"]


def test_filter_by_category(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, category="concert")) == ["EVT-001", "EVT-002"]
    assert codes(search(client, category="sports")) == ["EVT-003"]


def test_filter_by_date_range_is_inclusive(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    response = search(
        client,
        date_from=future_datetime(days=15).isoformat(),
        date_to=future_datetime(days=25).isoformat(),
    )

    assert codes(response) == ["EVT-002"]


def test_filter_by_price_range_is_inclusive(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, min_price="30.00", max_price="50.00")) == ["EVT-001", "EVT-002"]
    assert codes(search(client, max_price="15.00")) == ["EVT-003"]
    assert codes(search(client, min_price="45.00")) == ["EVT-001"]


def test_filters_combine_with_and(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, category="concert", venue="phoenix")) == ["EVT-001"]
    assert codes(search(client, category="sports", venue="Blue Hall")) == []


def test_search_without_filters_returns_every_upcoming_event(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client)) == ["EVT-001", "EVT-002", "EVT-003"]


def test_search_returns_an_empty_page_when_nothing_matches(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    response = search(client, name="nothing-like-this")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["items"] == []
    assert body["total"] == 0


# ------------------------------------------------------------------------------- time


def test_past_events_are_excluded_from_search_by_default(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert "EVT-004" not in codes(search(client))


def test_include_past_reveals_events_that_already_started(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client, include_past="true")) == [
        "EVT-004",
        "EVT-001",
        "EVT-002",
        "EVT-003",
    ]


def test_event_listing_also_accepts_include_past(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    response = client.get("/api/events", params={"include_past": "true"})

    assert response.status_code == 200, response.text
    assert response.json()["total"] == 4


# -------------------------------------------------------------------------- pagination


def test_search_is_paginated(client, admin_token) -> None:
    for index in range(1, 6):
        created = create_event(
            client,
            admin_token,
            event_code=f"PAGE-{index:03d}",
            name=f"Paged Event {index}",
            event_datetime=future_datetime(days=index).isoformat(),
        )
        assert created.status_code == 201, created.text

    first = search(client, page=1, page_size=2)
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["total"] == 5
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert [item["event_code"] for item in body["items"]] == ["PAGE-001", "PAGE-002"]

    third = search(client, page=3, page_size=2)
    assert [item["event_code"] for item in third.json()["items"]] == ["PAGE-005"]

    beyond = search(client, page=9, page_size=2)
    assert beyond.json()["items"] == []
    assert beyond.json()["total"] == 5


def test_search_results_are_ordered_by_start_time(client, admin_token) -> None:
    seed_catalogue(client, admin_token)

    assert codes(search(client)) == ["EVT-001", "EVT-002", "EVT-003"]


# -------------------------------------------------------------------------- validation


@pytest.mark.parametrize(
    ("params", "reason"),
    [
        ({"category": "opera"}, "unknown category"),
        ({"page": 0}, "page below one"),
        ({"page_size": 500}, "page size above the maximum"),
        ({"min_price": "-1.00"}, "negative price"),
        ({"date_from": "not-a-date"}, "unparseable date"),
        ({"date_from": "2030-01-01T00:00:00"}, "naive datetime"),
    ],
)
def test_search_rejects_invalid_filters(client, params, reason) -> None:
    # Control: without this, a 404/422 from a missing route would look like a pass.
    assert client.get(SEARCH).status_code == 200

    response = search(client, **params)

    error = assert_error(response, status=422, code="VALIDATION_ERROR")
    assert error["details"]["errors"], "validation errors must name the offending field"


def test_search_rejects_an_inverted_date_range(client) -> None:
    assert client.get(SEARCH).status_code == 200

    response = search(
        client,
        date_from=future_datetime(days=30).isoformat(),
        date_to=future_datetime(days=10).isoformat(),
    )

    assert_error(response, status=422, code="VALIDATION_ERROR")


def test_search_rejects_an_inverted_price_range(client) -> None:
    assert client.get(SEARCH).status_code == 200

    response = search(client, min_price="100.00", max_price="10.00")

    assert_error(response, status=422, code="VALIDATION_ERROR")


def test_search_treats_sql_wildcards_as_literal_text(client, admin_token) -> None:
    """A `%` typed by a user must not turn into a match-everything wildcard."""
    created = create_event(client, admin_token, event_code="WILD-001", name="100% Acoustic")
    assert created.status_code == 201, created.text
    create_event(client, admin_token, event_code="WILD-002", name="Something Else")

    assert codes(search(client, name="100%")) == ["WILD-001"]
    assert codes(search(client, name="%")) == ["WILD-001"]
