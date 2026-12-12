"""Booking routes: the caller's own bookings."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.clock import Clock, get_clock
from app.core.dependencies import get_current_user
from app.core.pagination import PageParams
from app.database.session import get_db
from app.models.booking import Booking
from app.models.user import User
from app.schemas.booking import BookingPage, BookingRead
from app.services.booking_service import BookingService

router = APIRouter(prefix="/bookings", tags=["bookings"])


@router.get(
    "/me",
    response_model=BookingPage,
    summary="List the authenticated user's bookings",
    description=(
        "Returns only the caller's own bookings, newest first, including cancelled ones so "
        "history stays visible."
    ),
    responses={401: {"description": "Missing, invalid or expired token."}},
)
def my_bookings(
    page: Annotated[PageParams, Depends()],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BookingPage:
    items, total = BookingService(db).list_for_user(
        user=current_user, page=page.page, page_size=page.page_size
    )
    return BookingPage(
        items=[BookingRead.model_validate(booking) for booking in items],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


@router.post(
    "/{booking_id}/cancel",
    response_model=BookingRead,
    summary="Cancel a booking",
    description=(
        "Only the booking's owner may cancel, and only before the event starts. The status "
        "becomes CANCELLED, cancelled_at is recorded and the seats return to inventory."
    ),
    responses={
        400: {"description": "The event has already started."},
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "The booking belongs to another user."},
        404: {"description": "Booking not found."},
        409: {"description": "The booking was already cancelled."},
    },
)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    clock: Clock = Depends(get_clock),
) -> Booking:
    return BookingService(db).cancel(booking_id=booking_id, user=current_user, now=clock.now())
