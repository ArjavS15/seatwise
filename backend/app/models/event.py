"""Events and their seat inventory.

Two invariants are enforced by the database itself, not only by application code:

* ``available_seats >= 0`` - a booking can never oversell an event (Rule 7).
* ``available_seats <= total_seats`` - adding seats or restoring cancelled seats can
  never inflate inventory beyond what exists.
"""

import enum
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Identity,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class EventCategory(enum.StrEnum):
    """Fixed category set, so filtering stays meaningful and testable."""

    CONCERT = "concert"
    CONFERENCE = "conference"
    SPORTS = "sports"
    THEATRE = "theatre"


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("ticket_price >= 0", name="ticket_price_non_negative"),
        CheckConstraint("total_seats > 0", name="total_seats_positive"),
        CheckConstraint("available_seats >= 0", name="available_seats_non_negative"),
        CheckConstraint("available_seats <= total_seats", name="available_within_total"),
        Index("ix_events_event_datetime", "event_datetime"),
        Index("ix_events_category", "category"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    event_code: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    venue: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[EventCategory] = mapped_column(
        SAEnum(
            EventCategory,
            name="event_category",
            native_enum=False,
            create_constraint=True,
            length=20,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        nullable=False,
    )
    event_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, nullable=False)
    available_seats: Mapped[int] = mapped_column(Integer, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    bookings: Mapped[list["Booking"]] = relationship(back_populates="event")  # noqa: F821

    @property
    def seats_booked(self) -> int:
        """Seats already sold, derived from inventory."""
        return self.total_seats - self.available_seats

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Event id={self.id} code={self.event_code!r} available={self.available_seats}>"
