"""Administrator-only aggregate metrics for the dashboard."""

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.event import Event


class AdminService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def stats(self, *, now: datetime) -> dict[str, int]:
        """Global counters for the dashboard.

        ``total_bookings`` counts every booking ever made, including cancelled ones, because
        it is a history metric. ``seats_available`` sums the remaining inventory of events
        that have not started, which is what an administrator can still sell.
        """
        return {
            "total_events": self._count(Event),
            "upcoming_events": self._count(Event, Event.event_datetime > now),
            "total_bookings": self._count(Booking),
            "seats_available": self.db.scalar(
                select(func.coalesce(func.sum(Event.available_seats), 0)).where(
                    Event.event_datetime > now
                )
            )
            or 0,
        }

    def _count(self, model, *conditions) -> int:
        return self.db.scalar(select(func.count()).select_from(model).where(*conditions)) or 0
