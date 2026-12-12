"""Data access for events."""

from datetime import datetime

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.event import Event


class EventRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, event_id: int) -> Event | None:
        return self.db.get(Event, event_id)

    def get_by_code(self, event_code: str) -> Event | None:
        return self.db.scalar(select(Event).where(Event.event_code == event_code))

    def add(self, event: Event) -> Event:
        self.db.add(event)
        return event

    def delete(self, event: Event) -> None:
        self.db.delete(event)

    def has_bookings(self, event_id: int) -> bool:
        return (
            self.db.scalar(
                select(func.count()).select_from(Booking).where(Booking.event_id == event_id)
            )
            or 0
        ) > 0

    def list_events(
        self, *, now: datetime, include_past: bool, offset: int, limit: int
    ) -> tuple[list[Event], int]:
        """Events that have not started yet (unless ``include_past``), soonest first."""
        conditions = [] if include_past else [Event.event_datetime > now]
        return self._paginate(
            select(Event).where(*conditions).order_by(Event.event_datetime, Event.id),
            conditions,
            offset=offset,
            limit=limit,
        )

    def _paginate(
        self,
        query: Select[tuple[Event]],
        conditions: list,
        *,
        offset: int,
        limit: int,
    ) -> tuple[list[Event], int]:
        total = self.db.scalar(select(func.count()).select_from(Event).where(*conditions)) or 0
        items = list(self.db.scalars(query.offset(offset).limit(limit)).all())
        return items, total
