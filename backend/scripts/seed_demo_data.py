"""Seed demo data for screenshots and manual review (development database only)."""

import json
import sys

import httpx

from app.core.config import get_settings

BASE = "http://127.0.0.1:8010/api"
settings = get_settings()

EVENTS = [
    {
        "event_code": "SW-2026-001",
        "name": "Aurora Live",
        "description": "Orchestral electronic music with a full string section and a live lighting rig.",
        "venue": "Phoenix Arena",
        "category": "concert",
        "event_datetime": "2027-03-14T19:30:00+00:00",
        "ticket_price": "25.50",
        "total_seats": 120,
    },
    {
        "event_code": "SW-2026-002",
        "name": "Signal & Noise Summit",
        "description": "Two days of talks on distributed systems, observability and reliable products.",
        "venue": "The Exchange",
        "category": "conference",
        "event_datetime": "2027-04-02T09:00:00+00:00",
        "ticket_price": "120.00",
        "total_seats": 300,
    },
    {
        "event_code": "SW-2026-003",
        "name": "City Marathon Finals",
        "description": "The closing race of the city marathon series, finishing inside Riverside Stadium.",
        "venue": "Riverside Stadium",
        "category": "sports",
        "event_datetime": "2027-02-20T08:00:00+00:00",
        "ticket_price": "15.00",
        "total_seats": 5000,
    },
    {
        "event_code": "SW-2026-004",
        "name": "The Glass Menagerie",
        "description": "A four-night run of the Williams classic, staged in the round with a minimal set.",
        "venue": "Old Vic Room",
        "category": "theatre",
        "event_datetime": "2027-02-27T18:00:00+00:00",
        "ticket_price": "45.00",
        "total_seats": 80,
    },
    {
        "event_code": "SW-2026-005",
        "name": "Midnight Jazz Quartet",
        "description": "A late set from the quartet, drawn from their new record and the standards.",
        "venue": "Blue Hall",
        "category": "concert",
        "event_datetime": "2027-02-12T21:00:00+00:00",
        "ticket_price": "30.00",
        "total_seats": 60,
    },
    {
        "event_code": "SW-2026-006",
        "name": "Chamber Night",
        "description": "An intimate chamber performance for a small audience, followed by a Q&A.",
        "venue": "The Salon",
        "category": "concert",
        "event_datetime": "2027-02-08T19:00:00+00:00",
        "ticket_price": "40.00",
        "total_seats": 12,
    },
    {
        "event_code": "SW-2025-099",
        "name": "Spring Gala",
        "description": "Last season's gala, kept as a past event for administrators.",
        "venue": "Grand Hall",
        "category": "theatre",
        "event_datetime": "2026-05-10T18:00:00+00:00",
        "ticket_price": "75.00",
        "total_seats": 200,
    },
]


def main() -> int:
    with httpx.Client(timeout=20) as client:
        login = client.post(
            f"{BASE}/auth/login",
            json={"email": settings.seed_admin_email, "password": settings.seed_admin_password},
        )
        if login.status_code != 200:
            print(f"admin login failed: {login.status_code} {login.text}", file=sys.stderr)
            return 1
        admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        created = 0
        for event in EVENTS:
            response = client.post(f"{BASE}/events", json=event, headers=admin_headers)
            if response.status_code == 201:
                created += 1
            elif response.status_code != 409:
                print(
                    f"could not create {event['event_code']}: {response.status_code} {response.text}"
                )

        user = client.post(
            f"{BASE}/auth/register",
            json={
                "full_name": "Ada Lovelace",
                "email": "demo@seatwise.dev",
                "password": "Secret123!",
            },
        )
        if user.status_code == 201:
            user_token = user.json()["access_token"]
        else:
            user_token = client.post(
                f"{BASE}/auth/login",
                json={"email": "demo@seatwise.dev", "password": "Secret123!"},
            ).json()["access_token"]
        user_headers = {"Authorization": f"Bearer {user_token}"}

        # Give the demo user one confirmed booking and one cancelled booking, so both
        # statuses appear on the My bookings screen.
        events = client.get(f"{BASE}/events", params={"page_size": 50}).json()["items"]
        by_code = {event["event_code"]: event for event in events}

        if "SW-2026-005" in by_code:
            client.post(
                f"{BASE}/events/{by_code['SW-2026-005']['id']}/book",
                json={"tickets": 2},
                headers=user_headers,
            )
        if "SW-2026-004" in by_code:
            booking = client.post(
                f"{BASE}/events/{by_code['SW-2026-004']['id']}/book",
                json={"tickets": 1},
                headers=user_headers,
            )
            if booking.status_code == 201:
                client.post(f"{BASE}/bookings/{booking.json()['id']}/cancel", headers=user_headers)

        stats = client.get(f"{BASE}/admin/stats", headers=admin_headers).json()
        print(json.dumps({"events_created": created, "stats": stats}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
