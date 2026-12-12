"""Data access for events."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import Select, func, select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.event import Event, EventCategory


def _contains(term: str) -> str:
    """Build a LIKE pattern that treats the user's text literally.

    Without escaping, a "%" typed into the search box would match every event and "_"
    would match any single character, which is surprising and hides real results.
    """
    escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


class EventRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, event_id: int) -> Event | None:
        return self.db.get(Event, event_id)

    def get_for_update(self, event_id: int) -> Event | None:
        """Read the event row and lock it until the surrounding transaction ends.

        Booking reads the ticket price, checks the remaining seats and decrements them;
        without this lock two concurrent requests can all pass the check and oversell.
        """
        return self.db.scalar(select(Event).where(Event.id == event_id).with_for_update())

    def add_seats(self, event_id: int, seats: int) -> None:
        """Increase total and available inventory in a single statement.

        Expressing the change as ``column = column + n`` lets the database do the
        arithmetic on the current row value, so an add-seats request cannot overwrite a
        concurrent booking's decrement.
        """
        self.db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(
                total_seats=Event.total_seats + seats,
                available_seats=Event.available_seats + seats,
            )
            .execution_options(synchronize_session=False)
        )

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
        return self.search(now=now, include_past=include_past, offset=offset, limit=limit)

    def search(
        self,
        *,
        now: datetime,
        include_past: bool,
        name: str | None = None,
        venue: str | None = None,
        category: EventCategory | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        min_price: Decimal | None = None,
        max_price: Decimal | None = None,
        offset: int = 0,
        limit: int = 20,
    ) -> tuple[list[Event], int]:
        conditions = []
        if not include_past:
            conditions.append(Event.event_datetime > now)
        if name:
            conditions.append(Event.name.ilike(_contains(name), escape="\\"))
        if venue:
            conditions.append(Event.venue.ilike(_contains(venue), escape="\\"))
        if category is not None:
            conditions.append(Event.category == category)
        if date_from is not None:
            conditions.append(Event.event_datetime >= date_from)
        if date_to is not None:
            conditions.append(Event.event_datetime <= date_to)
        if min_price is not None:
            conditions.append(Event.ticket_price >= min_price)
        if max_price is not None:
            conditions.append(Event.ticket_price <= max_price)

        query = select(Event).where(*conditions).order_by(Event.event_datetime, Event.id)
        return self._paginate(query, conditions, offset=offset, limit=limit)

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
