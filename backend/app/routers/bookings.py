"""Booking routes: the caller's own bookings."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.pagination import PageParams
from app.database.session import get_db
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
