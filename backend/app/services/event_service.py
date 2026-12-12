"""Event management rules.

Uniqueness of ``event_code`` is checked here for a clear 409 and enforced by the database
unique index as the final authority, which also closes the race between two simultaneous
administrators.
"""

from datetime import datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import EventCodeAlreadyExists, EventHasBookings, NotFound
from app.models.event import Event
from app.repositories.event_repository import EventRepository
from app.schemas.event import EventCreate, EventSearchParams, EventUpdate


class EventService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.events = EventRepository(db)

    def create(self, payload: EventCreate) -> Event:
        if self.events.get_by_code(payload.event_code) is not None:
            raise EventCodeAlreadyExists()

        event = Event(
            event_code=payload.event_code,
            name=payload.name,
            description=payload.description,
            venue=payload.venue,
            category=payload.category,
            event_datetime=payload.event_datetime,
            ticket_price=payload.ticket_price,
            # A new event always starts with its full inventory available.
            total_seats=payload.total_seats,
            available_seats=payload.total_seats,
            image_url=payload.image_url,
        )
        self.events.add(event)
        self._commit_or_code_conflict()
        self.db.refresh(event)
        return event

    def update(self, event_id: int, payload: EventUpdate) -> Event:
        event = self.get(event_id)

        existing = self.events.get_by_code(payload.event_code)
        # Keeping the event's own code is not a conflict; taking another event's is.
        if existing is not None and existing.id != event.id:
            raise EventCodeAlreadyExists()

        event.event_code = payload.event_code
        event.name = payload.name
        event.description = payload.description
        event.venue = payload.venue
        event.category = payload.category
        event.event_datetime = payload.event_datetime
        event.ticket_price = payload.ticket_price
        event.image_url = payload.image_url

        self._commit_or_code_conflict()
        self.db.refresh(event)
        return event

    def delete(self, event_id: int) -> None:
        event = self.get(event_id)

        if self.events.has_bookings(event.id):
            raise EventHasBookings()

        self.events.delete(event)
        try:
            self.db.commit()
        except IntegrityError as exc:
            # A booking created between the check and the delete hits the FK restriction.
            self.db.rollback()
            raise EventHasBookings() from exc

    def get(self, event_id: int) -> Event:
        event = self.events.get_by_id(event_id)
        if event is None:
            raise NotFound("Event not found.")
        return event

    def list_events(
        self, *, now: datetime, include_past: bool, page: int, page_size: int
    ) -> tuple[list[Event], int]:
        return self.events.list_events(
            now=now,
            include_past=include_past,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def search_events(
        self, params: EventSearchParams, *, now: datetime, page: int, page_size: int
    ) -> tuple[list[Event], int]:
        return self.events.search(
            now=now,
            include_past=params.include_past,
            name=params.name,
            venue=params.venue,
            category=params.category,
            date_from=params.date_from,
            date_to=params.date_to,
            min_price=params.min_price,
            max_price=params.max_price,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def _commit_or_code_conflict(self) -> None:
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise EventCodeAlreadyExists() from exc
