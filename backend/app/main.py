"""Seatwise API entrypoint.

The application factory keeps configuration, middleware and router wiring explicit and
keeps the module importable by tests without side effects beyond creating the engine.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.error_handlers import register_exception_handlers
from app.routers import admin, auth, bookings, events, health


def create_app() -> FastAPI:
    settings = get_settings()

    application = FastAPI(
        title="Seatwise API",
        version=settings.app_version,
        summary="Every seat. Every event. Seamlessly booked.",
        description=(
            "REST API for Seatwise, an event ticket booking platform.\n\n"
            "Authentication uses bearer JWTs obtained from `/api/auth/login`. "
            "Role-based authorisation is enforced server-side; a role sent by a client "
            "is never trusted."
        ),
        openapi_tags=[
            {"name": "health", "description": "Service and database readiness."},
            {"name": "auth", "description": "Registration, login and current user."},
            {"name": "events", "description": "Event discovery and administration."},
            {"name": "bookings", "description": "Ticket booking and cancellation."},
        ],
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health.router, prefix=settings.api_prefix)
    application.include_router(auth.router, prefix=settings.api_prefix)
    application.include_router(events.router, prefix=settings.api_prefix)
    application.include_router(bookings.router, prefix=settings.api_prefix)
    application.include_router(admin.router, prefix=settings.api_prefix)

    register_exception_handlers(application)

    return application


app = create_app()
