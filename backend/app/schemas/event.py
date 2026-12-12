"""Event request/response schemas.

Inventory fields (``total_seats`` / ``available_seats``) are deliberately absent from the
write models: seats change only through creation and the audited add-seats endpoint, so a
generic update can never make the inventory inconsistent with existing bookings.
"""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.models.event import EventCategory

EVENT_CODE_PATTERN = r"^[A-Z0-9][A-Z0-9-]{2,31}$"
Money = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]


class EventWrite(BaseModel):
    """Fields an administrator supplies when creating or replacing an event."""

    model_config = ConfigDict(str_strip_whitespace=True)

    event_code: str = Field(
        min_length=3,
        max_length=32,
        pattern=EVENT_CODE_PATTERN,
        description="Unique event code, normalised to uppercase (e.g. SW-2026-001).",
        examples=["SW-2026-001"],
    )
    name: str = Field(min_length=3, max_length=200, examples=["Aurora Live"])
    description: str = Field(min_length=1, max_length=5000)
    venue: str = Field(min_length=2, max_length=200, examples=["Phoenix Arena"])
    category: EventCategory
    event_datetime: AwareDatetime = Field(
        description="Timezone-aware start date and time. Past dates are allowed for backfilling."
    )
    ticket_price: Money = Field(description="Price per ticket. Decimal string in responses.")
    total_seats: int = Field(gt=0, le=100_000, description="Initial seat inventory.")
    image_url: str | None = Field(default=None, max_length=500)

    @field_validator("event_code", mode="before")
    @classmethod
    def _normalise_event_code(cls, value: object) -> object:
        """Uppercase and trim the code so uniqueness is case-insensitive by construction."""
        if isinstance(value, str):
            return value.strip().upper()
        return value


class EventCreate(EventWrite):
    pass


class EventUpdate(EventWrite):
    """A full replacement of the editable fields. Seat inventory is not editable here."""


class EventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    description: str
    venue: str
    category: EventCategory
    event_datetime: datetime
    ticket_price: Decimal
    total_seats: int
    available_seats: int
    seats_booked: int
    image_url: str | None
    created_at: datetime
    updated_at: datetime


class EventPage(BaseModel):
    items: list[EventRead]
    total: int
    page: int
    page_size: int
