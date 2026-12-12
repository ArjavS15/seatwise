"""Administrator-only routes."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.clock import Clock, get_clock
from app.core.dependencies import require_admin
from app.database.session import get_db
from app.services.admin_service import AdminService

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminStats(BaseModel):
    total_events: int = Field(description="Every event in the catalogue.")
    upcoming_events: int = Field(description="Events that have not started yet.")
    total_bookings: int = Field(description="Every booking ever made, including cancelled.")
    seats_available: int = Field(description="Remaining seats across upcoming events.")


@router.get(
    "/stats",
    response_model=AdminStats,
    dependencies=[Depends(require_admin)],
    summary="Dashboard statistics",
    description="Administrator only. Global counters for the overview screen.",
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "Administrator access required."},
    },
)
def stats(db: Session = Depends(get_db), clock: Clock = Depends(get_clock)) -> AdminStats:
    return AdminStats(**AdminService(db).stats(now=clock.now()))
