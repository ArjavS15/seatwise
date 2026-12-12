"""Database engine and session lifecycle.

The engine is created once per process. Sessions are short-lived: one per request,
closed by the ``get_db`` dependency, and never shared between threads.
"""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

# ``pool_pre_ping`` discards connections that a database restart has killed, instead of
# surfacing a stale-connection error on the next request.
engine = create_engine(settings.database_url, pool_pre_ping=True, future=True)

SessionLocal = sessionmaker(
    bind=engine,
    class_=Session,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db() -> Iterator[Session]:
    """FastAPI dependency yielding a session that is always closed afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
