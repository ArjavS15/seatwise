"""Model package.

Importing this package registers every mapper with ``Base.metadata``. Alembic's
autogenerate and the ORM both rely on that single import point.
"""

from app.models.booking import Booking, BookingStatus
from app.models.event import Event, EventCategory
from app.models.user import User, UserRole

__all__ = [
    "Booking",
    "BookingStatus",
    "Event",
    "EventCategory",
    "User",
    "UserRole",
]
