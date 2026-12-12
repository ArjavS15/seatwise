"""Data access for bookings."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.booking import Booking


class BookingRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, booking_id: int) -> Booking | None:
        return self.db.get(Booking, booking_id)

    def add(self, booking: Booking) -> Booking:
        self.db.add(booking)
        return booking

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
