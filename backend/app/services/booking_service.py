"""Booking engine: ticket purchases, seat inventory and cancellation.

The service owns the transaction boundary. The route calls it once and receives either a
committed booking or a domain error; no partial state is ever persisted.
"""

from datetime import datetime

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.errors import (
    BookingAlreadyCancelled,
    EventAlreadyStarted,
    Forbidden,
    InsufficientSeats,
    NotFound,
)
from app.core.references import generate_booking_reference
from app.models.booking import Booking, BookingStatus
from app.models.event import Event
from app.models.user import User
from app.repositories.booking_repository import BookingRepository
from app.repositories.event_repository import EventRepository

MAX_REFERENCE_ATTEMPTS = 5


class BookingService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.bookings = BookingRepository(db)
        self.events = EventRepository(db)

    def book(self, *, event_id: int, user: User, tickets: int, now: datetime) -> Booking:
        """Create a confirmed booking and decrement the event's inventory.

        Rule 2: the quantity is validated by the schema (whole, at least one) and checked
        against the remaining seats here.
        Rule 3: an event that has started cannot be booked.
        Rule 4: the current ticket price is snapshotted and the total is price × tickets.
        """
        # Lock the event row for the rest of the transaction. Concurrent bookers queue
        # here, so the seat check and the decrement below cannot interleave (Rule 7).
        event = self._event_for_update_or_404(event_id)
        self._ensure_bookable(event, tickets, now)
        price = event.ticket_price
        event.available_seats = event.available_seats - tickets

        booking = Booking(
            booking_reference=self._unique_reference(),
            user_id=user.id,
            event_id=event.id,
            tickets=tickets,
            ticket_price_at_booking=price,
            total_price=price * tickets,
            booking_datetime=now,
            status=BookingStatus.CONFIRMED,
        )
        self.bookings.add(booking)

        # Inventory change and booking insertion commit together or not at all.
        self.db.commit()
        self.db.refresh(booking)
        return booking

    def add_seats(self, *, event_id: int, seats: int) -> Event:
        """Rule 6: increase total and available inventory together.

        The change is a single ``column = column + n`` statement, so it can never overwrite
        a booking that decrements the same row concurrently.
        """
        event = self._event_or_404(event_id)
        self.events.add_seats(event_id=event_id, seats=seats)
        self.db.commit()
        self.db.refresh(event)
        return event

    def cancel(self, *, booking_id: int, user: User, now: datetime) -> Booking:
        """Rule 5: the owner cancels before the event starts, exactly once.

        The status change and the seat restoration share one transaction, so a failure
        between them cannot leave the inventory inconsistent.
        """
        booking = self.bookings.get_by_id(booking_id)
        if booking is None:
            raise NotFound("Booking not found.")
        if booking.user_id != user.id:
            raise Forbidden("You can only cancel your own bookings.")
        if booking.status is BookingStatus.CANCELLED:
            raise BookingAlreadyCancelled()
        if booking.event.event_datetime <= now:
            raise EventAlreadyStarted(
                "This event has already started, so the booking can no longer be cancelled."
            )

        # Conditional update: if another request cancels first, this changes no rows.
        if not self.bookings.mark_cancelled(booking_id=booking_id, cancelled_at=now):
            self.db.rollback()
            raise BookingAlreadyCancelled()

        self._release_seats(event_id=booking.event_id, tickets=booking.tickets)

        self.db.commit()
        self.db.refresh(booking)
        return booking

    def _release_seats(self, *, event_id: int, tickets: int) -> None:
        """Return the tickets to inventory inside the caller's transaction."""
        self.db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(available_seats=Event.available_seats + tickets)
            .execution_options(synchronize_session=False)
        )

    def list_for_user(self, *, user: User, page: int, page_size: int) -> tuple[list[Booking], int]:
        return self.bookings.list_for_user(
            user_id=user.id, offset=(page - 1) * page_size, limit=page_size
        )

    def _event_or_404(self, event_id: int) -> Event:
        event = self.events.get_by_id(event_id)
        if event is None:
            raise NotFound("Event not found.")
        return event

    def _event_for_update_or_404(self, event_id: int) -> Event:
        event = self.events.get_for_update(event_id)
        if event is None:
            raise NotFound("Event not found.")
        return event

    def _ensure_bookable(self, event: Event, tickets: int, now: datetime) -> None:
        if event.event_datetime <= now:
            raise EventAlreadyStarted()
        if tickets > event.available_seats:
            raise InsufficientSeats(details={"available_seats": event.available_seats})

    def _unique_reference(self) -> str:
        """Generate a reference that is not already in use.

        The probability of a collision is negligible, and the unique index remains the
        authority; this check exists so that a collision retries instead of failing.
        """
        for _ in range(MAX_REFERENCE_ATTEMPTS):
            reference = generate_booking_reference()
            if not self.bookings.reference_exists(reference):
                return reference
        raise RuntimeError("Could not generate a unique booking reference.")
