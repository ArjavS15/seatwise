"""Application errors.

Business rules raise these instead of returning ad-hoc dictionaries. One exception
handler in ``error_handlers`` turns them into the single documented error envelope, so
every failure the client sees has the same shape:

    {"error": {"code": "...", "message": "...", "details": {...} | null}}

``code`` is the stable contract the frontend branches on; ``message`` is for humans.
"""

from typing import Any


class AppError(Exception):
    """Base class for expected, client-facing failures."""

    code: str = "INTERNAL_ERROR"
    status_code: int = 400
    default_message: str = "The request could not be completed."

    def __init__(
        self,
        message: str | None = None,
        *,
        details: dict[str, Any] | None = None,
    ) -> None:
        self.message = message or self.default_message
        self.details = details
        super().__init__(self.message)


class EmailAlreadyRegistered(AppError):
    code = "EMAIL_ALREADY_REGISTERED"
    status_code = 409
    default_message = "An account with this email address already exists."


class InvalidCredentials(AppError):
    code = "INVALID_CREDENTIALS"
    status_code = 401
    default_message = "Invalid email or password."


class AccountInactive(AppError):
    code = "ACCOUNT_INACTIVE"
    status_code = 403
    default_message = "This account has been deactivated."


class TokenMissing(AppError):
    code = "TOKEN_MISSING"
    status_code = 401
    default_message = "Authentication credentials were not provided."


class InvalidToken(AppError):
    code = "INVALID_TOKEN"
    status_code = 401
    default_message = "The authentication token is invalid."


class TokenExpired(AppError):
    code = "TOKEN_EXPIRED"
    status_code = 401
    default_message = "The authentication token has expired."


class Forbidden(AppError):
    code = "FORBIDDEN"
    status_code = 403
    default_message = "You do not have permission to perform this action."


class NotFound(AppError):
    code = "NOT_FOUND"
    status_code = 404
    default_message = "The requested resource was not found."


class EventCodeAlreadyExists(AppError):
    code = "EVENT_CODE_ALREADY_EXISTS"
    status_code = 409
    default_message = "An event with this code already exists."


class EventHasBookings(AppError):
    code = "EVENT_HAS_BOOKINGS"
    status_code = 409
    default_message = (
        "This event already has bookings. Cancel the bookings before deleting the event."
    )


class EventAlreadyStarted(AppError):
    code = "EVENT_ALREADY_STARTED"
    status_code = 400
    default_message = "This event has already started."


class InsufficientSeats(AppError):
    code = "INSUFFICIENT_SEATS"
    status_code = 409
    default_message = "There are not enough seats left for this event."


class BookingAlreadyCancelled(AppError):
    code = "BOOKING_ALREADY_CANCELLED"
    status_code = 409
    default_message = "This booking has already been cancelled."
