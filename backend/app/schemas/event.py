"""Event request/response schemas.

Inventory fields (``total_seats`` / ``available_seats``) are deliberately absent from the
write models: seats change only through creation and the audited add-seats endpoint, so a
generic update can never make the inventory inconsistent with existing bookings.
"""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.event import EventCategory

EVENT_CODE_PATTERN = r"^[A-Z0-9][A-Z0-9-]{2,31}$"
Money = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]


class EventBase(BaseModel):
    """Editable event fields.

    Inventory is deliberately absent: seats change only at creation and through the audited
    add-seats endpoint, so no generic update can make the inventory inconsistent with
    existing bookings.
    """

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
    image_url: str | None = Field(default=None, max_length=500)

    @field_validator("event_code", mode="before")
    @classmethod
    def _normalise_event_code(cls, value: object) -> object:
        """Uppercase and trim the code so uniqueness is case-insensitive by construction."""
        if isinstance(value, str):
            return value.strip().upper()
        return value


class EventCreate(EventBase):
    total_seats: int = Field(gt=0, le=100_000, description="Initial seat inventory.")


class EventUpdate(EventBase):
    """A full replacement of the editable fields; seat inventory is not part of it."""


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


class EventSearchParams(BaseModel):
    """Filters for the discovery endpoints.

    Every supplied filter must match (AND) and every omitted filter is ignored, so the
    same model serves both "browse" and "search".
    """

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(None, max_length=200, description="Case-insensitive event name.")
    venue: str | None = Field(None, max_length=200, description="Case-insensitive venue.")
    category: EventCategory | None = None
    date_from: AwareDatetime | None = Field(None, description="Inclusive start of the window.")
    date_to: AwareDatetime | None = Field(None, description="Inclusive end of the window.")
    min_price: Money | None = Field(None, description="Inclusive minimum ticket price.")
    max_price: Money | None = Field(None, description="Inclusive maximum ticket price.")
    include_past: bool = Field(False, description="Include events that have already started.")

    @model_validator(mode="after")
    def _validate_ranges(self) -> "EventSearchParams":
        has_date_range = self.date_from is not None and self.date_to is not None
        if has_date_range and self.date_from > self.date_to:
            raise ValueError("date_from must be earlier than or equal to date_to.")

        has_price_range = self.min_price is not None and self.max_price is not None
        if has_price_range and self.min_price > self.max_price:
            raise ValueError("min_price must be lower than or equal to max_price.")

        return self
