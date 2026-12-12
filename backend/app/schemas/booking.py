"""Booking request/response schemas."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.models.booking import BookingStatus
from app.models.event import EventCategory

# A hard upper bound keeps a single request from exhausting the connection while the
# event row is locked; the real limit is the event's remaining inventory.
MAX_TICKETS_PER_BOOKING = 100_000
MAX_SEATS_PER_REQUEST = 100_000


class BookingCreate(BaseModel):
    """Body of POST /api/events/{event_id}/book."""

    # StrictInt rejects 1.5, "2" and true, so a fractional or string quantity is a
    # validation error (422) rather than a silent coercion.
    tickets: StrictInt = Field(
        ge=1,
        le=MAX_TICKETS_PER_BOOKING,
        description="Whole number of tickets, at least one.",
        examples=[2],
    )


class AddSeatsRequest(BaseModel):
    """Body of POST /api/events/{event_id}/add-seats."""

    seats: StrictInt = Field(
        ge=1,
        le=MAX_SEATS_PER_REQUEST,
        description="Whole number of seats to add to the event's inventory.",
        examples=[50],
    )


class EventSummary(BaseModel):
    """The event fields a booking needs to be rendered."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: EventCategory
    event_datetime: datetime


class BookingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_reference: str
    tickets: int
    ticket_price_at_booking: Decimal
    total_price: Decimal
    booking_datetime: datetime
    status: BookingStatus
    cancelled_at: datetime | None
    event: EventSummary


class BookingPage(BaseModel):
    items: list[BookingRead]
    total: int
    page: int
    page_size: int
