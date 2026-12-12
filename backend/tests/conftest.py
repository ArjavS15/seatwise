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
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401  - registers all tables on Base.metadata
from app.core.config import get_settings
from app.database.base import Base
from app.database.session import get_db
from app.main import app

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
        connection.execute(
            text("TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE")
        )
    yield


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
    app.dependency_overrides.clear()
