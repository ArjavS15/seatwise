"""Data access for bookings."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.models.booking import Booking, BookingStatus


class BookingRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, booking_id: int) -> Booking | None:
        return self.db.get(Booking, booking_id)

    def add(self, booking: Booking) -> Booking:
        self.db.add(booking)
        return booking

    def mark_cancelled(self, *, booking_id: int, cancelled_at: datetime) -> bool:
        """Cancel a booking only if it is still CONFIRMED.

        The status is part of the WHERE clause, so two simultaneous cancellation requests
        cannot both succeed: the loser updates zero rows and is reported as a conflict.
        """
        result = self.db.execute(
            update(Booking)
            .where(Booking.id == booking_id, Booking.status == BookingStatus.CONFIRMED)
            .values(status=BookingStatus.CANCELLED, cancelled_at=cancelled_at)
            .execution_options(synchronize_session=False)
        )
        return result.rowcount == 1

    def reference_exists(self, booking_reference: str) -> bool:
        return (
            self.db.scalar(
                select(func.count())
                .select_from(Booking)
                .where(Booking.booking_reference == booking_reference)
            )
            or 0
        ) > 0

    def list_for_user(self, *, user_id: int, offset: int, limit: int) -> tuple[list[Booking], int]:
        """A user's bookings, newest first, with the event eager-loaded."""
        total = (
            self.db.scalar(
                select(func.count()).select_from(Booking).where(Booking.user_id == user_id)
            )
            or 0
        )
        query = (
            select(Booking)
            .where(Booking.user_id == user_id)
            # id is a stable tie-breaker when two bookings share a timestamp.
            .order_by(Booking.booking_datetime.desc(), Booking.id.desc())
            .options(joinedload(Booking.event))
            .offset(offset)
            .limit(limit)
        )
        return list(self.db.scalars(query).unique().all()), total
