"""Shared test fixtures.

Tests run against the real PostgreSQL test database (``seatwise_test``), not SQLite:
row-level locking, CHECK constraints and FK behaviour are part of what the suite must
verify, and SQLite does not implement them faithfully.

Each test starts from empty tables. ``TRUNCATE`` is used rather than a rolled-back
transaction because the concurrency tests in Phase 5 need genuinely independent sessions.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, select, text
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401  - registers all tables on Base.metadata
from app.core.clock import Clock, get_clock
from app.core.config import get_settings
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models import User, UserRole
from tests.helpers import register_and_login

settings = get_settings()


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    """Session-wide engine pointing at the dedicated test database."""
    test_engine = create_engine(settings.test_database_url, pool_pre_ping=True, future=True)
    Base.metadata.drop_all(test_engine)
    Base.metadata.create_all(test_engine)
    yield test_engine
    test_engine.dispose()


@pytest.fixture(scope="session")
def session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, class_=Session, autoflush=False, expire_on_commit=False)


@pytest.fixture(autouse=True)
def clean_tables(engine: Engine) -> Iterator[None]:
    """Every test begins with empty tables and fresh identity sequences."""
    with engine.begin() as connection:
        connection.execute(text("TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture(autouse=True)
def reset_dependency_overrides() -> Iterator[None]:
    """Dependency overrides never leak between tests."""
    yield
    app.dependency_overrides.clear()


@pytest.fixture()
def db_session(session_factory: sessionmaker[Session]) -> Iterator[Session]:
    """A session for direct setup/assertions, independent of the API's session."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(session_factory: sessionmaker[Session]) -> Iterator[TestClient]:
    """HTTP client whose request handlers use the test database."""

    def override_get_db() -> Iterator[Session]:
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client


def _promote_to_admin(db_session: Session, email: str) -> None:
    user = db_session.scalar(select(User).where(User.email == email))
    assert user is not None
    user.role = UserRole.ADMIN
    db_session.commit()


@pytest.fixture()
def user_token(client: TestClient) -> str:
    """Access token for an ordinary USER account."""
    return register_and_login(client, email="user@example.com")


@pytest.fixture()
def admin_token(client: TestClient, db_session: Session) -> str:
    """Access token for an ADMIN account.

    Registration always creates a USER, so the role is granted the only way the product
    allows: out of band, exactly like the seed command does.
    """
    token = register_and_login(client, email="admin@example.com")
    _promote_to_admin(db_session, "admin@example.com")
    return token


class FrozenClock:
    """Deterministic clock for time-dependent rules."""

    def __init__(self, moment) -> None:
        self._moment = moment

    def now(self):
        return self._moment


@pytest.fixture()
def freeze_time() -> Iterator[object]:
    """Override the injectable clock so time-based rules can be tested precisely.

    Usage: ``freeze_time(datetime(2026, 6, 1, tzinfo=UTC))``.
    """

    def _freeze(moment) -> FrozenClock:
        clock: Clock = FrozenClock(moment)
        app.dependency_overrides[get_clock] = lambda: clock
        return clock

    yield _freeze
