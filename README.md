# Seatwise

**Every seat. Every event. Seamlessly booked.**

Seatwise is a full-stack event ticket booking platform: discover events, book seats
transactionally, manage your bookings, and cancel eligible reservations. Administrators
create events, add seats, and manage inventory.

This repository is built as a TDD kata submission: the test is written first, the
implementation follows, and the Git history records that cycle honestly.

## Status

Phase 2 — project foundation (backend skeleton, database schema, Docker Postgres, frontend shell).

The agreed architecture, database design, API contract and test plan live in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 3, React Router, Axios |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic 2 |
| Database | PostgreSQL 16 (Docker, host port 5433) |
| Testing | Pytest, HTTPX, Vitest, React Testing Library |

Setup, migration and test instructions are added in Phase 8. Until then, see
`.env.example` files and `docker-compose.yml`.
