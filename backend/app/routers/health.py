"""Liveness and readiness probe.

Used by Docker healthchecks and by the developer to confirm that the API is up *and*
that the database it depends on is reachable. A database outage reports ``503`` so an
orchestrator does not route traffic to an instance that cannot serve requests.
"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.session import get_db

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    summary="Report API and database health",
    responses={503: {"description": "The database is unreachable."}},
)
def health(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    database = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001 - any connection failure means "not ready"
        database = "unavailable"
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {
        "status": "ok" if database == "ok" else "degraded",
        "environment": settings.app_env,
        "version": settings.app_version,
        "database": database,
    }
