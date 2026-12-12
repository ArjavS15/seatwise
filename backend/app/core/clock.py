"""Injectable clock.

Business rules such as "an event that has already started cannot be booked" depend on
the current time. Reading ``datetime.now()`` directly would make those rules impossible
to test deterministically, so the current time is supplied through this small seam and
overridden in tests.
"""

from datetime import UTC, datetime
from typing import Protocol


class Clock(Protocol):
    """Provides the current instant, always timezone-aware and in UTC."""

    def now(self) -> datetime: ...


class SystemClock:
    """Production clock backed by the operating system."""

    def now(self) -> datetime:
        return datetime.now(UTC)


def get_clock() -> Clock:
    """FastAPI dependency returning the active clock."""
    return SystemClock()
