"""Event routes: public discovery plus administrator management."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.clock import Clock, get_clock
from app.core.dependencies import get_current_user, require_admin
from app.core.pagination import PageParams
from app.database.session import get_db
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import AddSeatsRequest, BookingCreate, BookingRead
from app.schemas.event import (
    EventCreate,
    EventPage,
    EventRead,
    EventSearchParams,
    EventUpdate,
)
from app.services.booking_service import BookingService
from app.services.event_service import EventService

router = APIRouter(prefix="/events", tags=["events"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=EventRead,
    dependencies=[Depends(require_admin)],
    summary="Create an event",
    description="Administrator only. The event starts with its full seat inventory available.",
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "Administrator access required."},
        409: {"description": "An event with this code already exists."},
    },
)
def create_event(payload: EventCreate, db: Session = Depends(get_db)) -> Event:
    return EventService(db).create(payload)


@router.get(
    "",
    response_model=EventPage,
    summary="List upcoming events",
    description=(
        "Public. Returns events that have not started yet, soonest first. "
        "Pass include_past=true to include events that have already started."
    ),
)
def list_events(
    page: Annotated[PageParams, Depends()],
    include_past: bool = Query(False, description="Include events that already started."),
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> EventPage:
    items, total = EventService(db).list_events(
        now=clock.now(),
        include_past=include_past,
        page=page.page,
        page_size=page.page_size,
    )
    return EventPage(
        items=[EventRead.model_validate(event) for event in items],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


# Declared before "/{event_id}" so that "search" is never captured as an event id.
@router.get(
    "/search",
    response_model=EventPage,
    summary="Search and filter events",
    description=(
        "Public. Filters by name, venue, category, date range and price range. "
        "Filters combine with AND; omitted filters do not restrict the result. "
        "Results exclude events that have already started unless include_past is true."
    ),
    responses={422: {"description": "A filter value is invalid or the ranges are inverted."}},
)
def search_events(
    params: Annotated[EventSearchParams, Query()],
    page: Annotated[PageParams, Depends()],
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> EventPage:
    items, total = EventService(db).search_events(
        params, now=clock.now(), page=page.page, page_size=page.page_size
    )
    return EventPage(
        items=[EventRead.model_validate(event) for event in items],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


@router.post(
    "/{event_id}/book",
    status_code=status.HTTP_201_CREATED,
    response_model=BookingRead,
    summary="Book tickets",
    description=(
        "Authenticated users only. Books a whole number of tickets, snapshots the current "
        "price and decrements the event's available seats atomically."
    ),
    responses={
        400: {"description": "The event has already started."},
        401: {"description": "Missing, invalid or expired token."},
        404: {"description": "Event not found."},
        409: {"description": "Not enough seats are available."},
        422: {"description": "The ticket quantity is invalid."},
    },
)
def book_tickets(
    event_id: int,
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    clock: Clock = Depends(get_clock),
) -> BookingRead:
    return BookingService(db).book(
        event_id=event_id,
        user=current_user,
        tickets=payload.tickets,
        now=clock.now(),
    )


@router.post(
    "/{event_id}/add-seats",
    response_model=EventRead,
    dependencies=[Depends(require_admin)],
    summary="Add seats to an event",
    description=(
        "Administrator only. Increases total and available inventory by the same amount, so "
        "the seats already sold are preserved."
    ),
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "Administrator access required."},
        404: {"description": "Event not found."},
        422: {"description": "The seat quantity is invalid."},
    },
)
def add_seats(
    event_id: int,
    payload: AddSeatsRequest,
    db: Session = Depends(get_db),
) -> Event:
    return BookingService(db).add_seats(event_id=event_id, seats=payload.seats)


@router.get(
    "/{event_id}",
    response_model=EventRead,
    summary="Get an event",
    description="Public.",
    responses={404: {"description": "Event not found."}},
)
def get_event(event_id: int, db: Session = Depends(get_db)) -> Event:
    return EventService(db).get(event_id)


@router.put(
    "/{event_id}",
    response_model=EventRead,
    dependencies=[Depends(require_admin)],
    summary="Update an event",
    description=(
        "Administrator only. Replaces the editable fields; seat inventory is managed by the "
        "add-seats endpoint instead."
    ),
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "Administrator access required."},
        404: {"description": "Event not found."},
        409: {"description": "Another event already uses this code."},
    },
)
def update_event(event_id: int, payload: EventUpdate, db: Session = Depends(get_db)) -> Event:
    return EventService(db).update(event_id, payload)


@router.delete(
    "/{event_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_admin)],
    summary="Delete an event",
    description=(
        "Administrator only. Refused with 409 while the event has bookings, because deleting "
        "it would destroy ticket history."
    ),
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "Administrator access required."},
        404: {"description": "Event not found."},
        409: {"description": "The event has bookings."},
    },
)
def delete_event(event_id: int, db: Session = Depends(get_db)) -> None:
    EventService(db).delete(event_id)
