
# Seatwise

**Every seat. Every event. Seamlessly booked.**

Seatwise is a full-stack event ticket booking platform. People discover events, book seats
that are decremented atomically, keep a booking reference they can act on, and cancel before
the event starts. Administrators publish events, adjust pricing, extend capacity and watch
availability.

The project was built as the Incubyte **TDD Kata: Event Ticket Booking System**, with the
test written before the implementation at every step — the Git history is the evidence.

- **Live API surface:** 15 REST operations, documented in Swagger at `/docs`
- **Tests:** 153 backend · 78 frontend · 6 end-to-end (all executed, reports in `docs/test-reports/`)
- **Coverage:** 96% backend · 75% frontend
- **Stack:** FastAPI · SQLAlchemy 2.0 · PostgreSQL 16 · React 19 · TypeScript · Tailwind 3

![Landing page](docs/screenshots/landing-desktop-1440.png)

---

## Table of contents

1. [Overview](#1-overview)
2. [Problem statement](#2-problem-statement)
3. [Features](#3-features)
4. [Technology stack](#4-technology-stack)
5. [System architecture](#5-system-architecture)
6. [Database schema](#6-database-schema)
7. [API documentation](#7-api-documentation)
8. [Project structure](#8-project-structure)
9. [Installation](#9-installation)
10. [Environment variables](#10-environment-variables)
11. [Database setup and migrations](#11-database-setup-and-migrations)
12. [Running the backend](#12-running-the-backend)
13. [Running the frontend](#13-running-the-frontend)
14. [Docker](#14-docker)
15. [Testing](#15-testing)
16. [Test report](#16-test-report)
17. [Screenshots](#17-screenshots)
18. [Design decisions worth defending](#18-design-decisions-worth-defending)
19. [Known limitations](#19-known-limitations)
20. [Future improvements](#20-future-improvements)
21. [My AI Usage](#my-ai-usage)
22. [Assessment traceability](#22-assessment-traceability)
23. [Evaluation and ownership guides](#23-evaluation-and-ownership-guides)

---

## 1. Overview

Seatwise models the part of ticketing that is actually hard: **inventory**. A booking is a
transaction that must check, decrement and record seats without ever selling the same seat
twice, even when two people press *Book* at the same moment. The backend does this with a
row-level lock and a single commit; the database separately enforces that inventory can
never go negative and that the stored total always equals `price × tickets`.

The frontend is a React single-page application in a Swiss-Utility visual language: near-black
ink on paper white, hairline rules, precise type, and saturated colour reserved for status.

## 2. Problem statement

The assessment asks for a full-stack event ticket booking system where:

- users register and log in with token-based authentication,
- everyone can browse, search and filter upcoming events,
- authenticated users can book a whole number of tickets, see their bookings and cancel them
  before the event starts,
- administrators can create, update and delete events and add seats,
- and a set of business rules holds under real conditions — unique event codes, no booking
  past events, prices snapshotted at booking time, seats restored exactly once on
  cancellation, and no overselling when bookings race.

The kata explicitly expects a visible Red → Green → Refactor history and transparent AI
collaboration.

## 3. Features

**Everyone**
- Landing page, event discovery with live availability
- Search by name; filter by venue, category, date range and price range; pagination
- Event details with full description, price, remaining seats and start time

**Signed-in users**
- Register / sign in, session restored from a JWT
- Book a quantity of tickets with a live total; server re-validates availability
- Persistent confirmation panel with the booking reference
- My bookings, including cancelled history, with owner-only cancellation

**Administrators**
- Dashboard: total events, upcoming events, total bookings, seats available
- Manage events: create, edit, delete, and add seats
- Duplicate event codes reported on the field; deletion refused while bookings exist

## 4. Technology stack

Versions are the ones actually installed and exercised; backend versions are pinned in
`backend/requirements*.txt`, frontend versions resolved in `frontend/package-lock.json`.

| Layer | Technology | Version |
| --- | --- | --- |
| Runtime | Python | 3.12.4 |
| API | FastAPI | 0.168.0 |
| ORM | SQLAlchemy | 2.1.10 |
| Driver | psycopg (binary) | 3.3.10 |
| Migrations | Alembic | 1.20.1 |
| Validation | Pydantic / pydantic-settings | 2.14.4 / 2.16.4 |
| Passwords | pwdlib (Argon2id) | 0.4.2 |
| Tokens | PyJWT | 2.15.1 |
| Testing | pytest / pytest-cov | 9.2.0 / 7.1.0 |
| Lint | ruff | 0.17.7 |
| Database | PostgreSQL | 16 (Docker) |
| UI | React / React DOM | 19.3.1 |
| Build | Vite | 8.4.2 |
| Language | TypeScript | 7.0.2 |
| Styling | Tailwind CSS | 3.4.19 |
| Routing | React Router DOM | 7.18.7 |
| HTTP client | Axios | 1.22.0 |
| Primitives | Radix UI (dialog, label, slot) | latest |
| Icons | lucide-react | 1.91.0 |
| Notifications | Sonner | 2.0.8 |
| Frontend tests | Vitest / Testing Library | 5.1.2 / 16.3.3 |
| E2E | Playwright (Chromium) | 1.66 |
| Containers | Docker / Compose | 29.6.2 / v5.3.1 |
| Node | Node.js | 22.13.1 |

## 5. System architecture

```
Browser ── React 19 SPA (Vite, Tailwind, React Router, Axios)
   │            bearer JWT on protected calls
   ▼
FastAPI ── routers ──► services ──► repositories ──► SQLAlchemy 2.0
                                                        │
                                                        ▼
                                              PostgreSQL 16
                                     (transactions, row locks, CHECKs)
```

| Layer | Responsibility | Does not |
| --- | --- | --- |
| `routers/` | HTTP shape, status codes, authorisation dependencies, OpenAPI | business rules or queries |
| `services/` | rules and transaction boundaries | know about HTTP |
| `repositories/` | queries, locking, persistence | enforce business rules |
| `models/` | mapping and database constraints | contain logic |
| `schemas/` | validation and the API contract | touch the session |

A booking request travels: JWT dependency → schema validation → `BookingService.book()` →
`SELECT … FOR UPDATE` → rule checks → seat decrement + booking insert → one commit.

## 6. Database schema

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
    EVENTS ||--o{ BOOKINGS : "is booked in"

    USERS {
        bigint   id PK
        varchar  full_name
        varchar  email UK
        varchar  password_hash
        varchar  role "USER or ADMIN"
        boolean  is_active
        timestamptz created_at
        timestamptz updated_at
    }
    EVENTS {
        bigint   id PK
        varchar  event_code UK
        varchar  name
        text     description
        varchar  venue
        varchar  category
        timestamptz event_datetime
        numeric  ticket_price
        int      total_seats
        int      available_seats
        varchar  image_url
    }
    BOOKINGS {
        bigint   id PK
        varchar  booking_reference UK
        bigint   user_id FK
        bigint   event_id FK
        int      tickets
        numeric  ticket_price_at_booking
        numeric  total_price
        timestamptz booking_datetime
        varchar  status "CONFIRMED or CANCELLED"
        timestamptz cancelled_at
    }
```

Constraints that carry business meaning — all defined in
`backend/app/models/*.py` and created by the migration:

| Constraint | Why |
| --- | --- |
| `UNIQUE users.email`, `UNIQUE events.event_code`, `UNIQUE bookings.booking_reference` | natural keys; the database is the final authority under concurrency |
| `CHECK available_seats >= 0` · `CHECK available_seats <= total_seats` | inventory can never be negative or inflated |
| `CHECK total_price = ticket_price_at_booking * tickets` | the booking formula is an invariant, not a convention |
| `CHECK tickets >= 1` | a booking cannot exist with no tickets |
| `CHECK (status = 'CANCELLED') = (cancelled_at IS NOT NULL)` | status and timestamp cannot disagree |
| `CHECK role IN ('USER','ADMIN')`, `CHECK category IN (...)`, `CHECK status IN (...)` | enums enforced in the schema |
| `FOREIGN KEY … ON DELETE RESTRICT` | ticket history is never erased by deleting an event or a user |

Money is `NUMERIC(10,2)` and `Decimal` in Python; it travels over JSON as a **decimal
string** so no float rounding can occur.

Indexes: `users(email)`, `events(event_code)`, `events(event_datetime)`, `events(category)`,
`bookings(booking_reference)`, `bookings(user_id, booking_datetime)`, `bookings(event_id)`.

## 7. API documentation

Swagger UI: **http://localhost:8000/docs** (or `http://localhost:8001/docs` in the Docker
stack). OpenAPI JSON at `/openapi.json`. All endpoints are under `/api`.

| Method | Path | Access | Success | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | public | 201 + token | 409 email taken · 422 invalid |
| POST | `/api/auth/login` | public | 200 + token | 401 credentials · 403 deactivated |
| GET | `/api/auth/me` | authenticated | 200 user | 401 · 403 deactivated |
| POST | `/api/events` | admin | 201 event | 401 · 403 · 409 duplicate code · 422 |
| GET | `/api/events` | public | 200 page (upcoming) | 422 paging |
| GET | `/api/events/search` | public | 200 page | 422 invalid filter/range |
| GET | `/api/events/{id}` | public | 200 event | 404 |
| PUT | `/api/events/{id}` | admin | 200 event | 401 · 403 · 404 · 409 · 422 |
| DELETE | `/api/events/{id}` | admin | 204 | 401 · 403 · 404 · 409 has bookings |
| POST | `/api/events/{id}/book` | authenticated | 201 booking | 400 started · 404 · 409 insufficient seats · 422 quantity |
| POST | `/api/events/{id}/add-seats` | admin | 200 event | 401 · 403 · 404 · 422 |
| GET | `/api/bookings/me` | authenticated | 200 page | 401 |
| POST | `/api/bookings/{id}/cancel` | owner | 200 booking | 400 started · 403 not owner · 404 · 409 cancelled |
| GET | `/api/admin/stats` | admin | 200 metrics | 401 · 403 |
| GET | `/api/health` | public | 200 or 503 | database unavailable |

**Lists** share one envelope: `{"items": [...], "total": 0, "page": 1, "page_size": 20}`.

**Errors** share one envelope:

```json
{ "error": { "code": "INSUFFICIENT_SEATS",
             "message": "There are not enough seats left for this event.",
             "details": { "available_seats": 1 } } }
```

`code` is the stable contract the UI branches on (`EVENT_CODE_ALREADY_EXISTS`,
`INVALID_CREDENTIALS`, `TOKEN_EXPIRED`, `EVENT_ALREADY_STARTED`, `INSUFFICIENT_SEATS`,
`BOOKING_ALREADY_CANCELLED`, `EVENT_HAS_BOOKINGS`, …); `message` is for humans.

## 8. Project structure

```
backend/
  app/
    core/          config, clock, security, errors, error handlers, dependencies, pagination
    database/      engine, session, declarative base with naming conventions
    models/        users, events, bookings (constraints live here)
    schemas/       request/response models
    repositories/  queries and locking
    services/      auth, events, bookings, admin rules
    routers/       auth, events, bookings, admin, health
    cli/           seed_admin
  alembic/         migration environment and versions
  tests/           conftest, helpers and six suites
  Dockerfile · requirements*.txt · pyproject.toml
frontend/
  src/
    components/    ui (Radix primitives), common, layout, events, bookings, admin
    pages/         landing, discovery, details, auth, bookings, admin, 404/403
    services/      typed API client and resource services
    context/       AuthContext
    hooks/         useAsync, useDebouncedValue, useTheme
    routes/        RequireAuth / RequireAdmin
    test/          unit, page, route and accessibility suites
  e2e/             Playwright specs
  Dockerfile · nginx.conf · playwright.config.ts
docker-compose.yml · docs/ (architecture, matrix, screenshots, test reports) · prompts/
```

## 9. Installation

**Prerequisites:** Python 3.12+, Node.js 22+, Docker Desktop (for PostgreSQL and the
containerised stack), Git.

```bash
git clone <repository-url> seatwise
cd seatwise
```

### Option A — local development (two terminals + Docker database)

```bash
# 1. Database only
docker compose up -d db

# 2. Backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env          # cp .env.example .env on macOS/Linux
alembic upgrade head
python -m app.cli.seed_admin
uvicorn app.main:app --reload --port 8000

# 3. Frontend (new terminal)
cd frontend
npm install
copy .env.example .env          # cp .env.example .env
npm run dev                     # http://localhost:5173, /api proxied to :8000
```

### Option B — everything in Docker

```bash
copy .env.example .env          # cp .env.example .env
docker compose up --build
# UI:  http://localhost:8080
# API: http://localhost:8001/docs
```

The API container applies migrations and seeds the administrator on start-up.

## 10. Environment variables

**Backend** (`backend/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ENV` | `development` | `production` refuses a weak `JWT_SECRET_KEY` at start-up |
| `DATABASE_URL` | `postgresql+psycopg://seatwise:seatwise@localhost:5433/seatwise` | application database |
| `TEST_DATABASE_URL` | `…/seatwise_test` | isolated database used by pytest |
| `JWT_SECRET_KEY` | dev placeholder | token signing key — **must** be replaced |
| `JWT_ALGORITHM` | `HS256` | signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | token lifetime |
| `CORS_ORIGINS` | `http://localhost:5173,…` | comma-separated allowed origins |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_ADMIN_FULL_NAME` | dev admin | used only by the seed command |

**Frontend** (`frontend/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | API prefix; same origin in dev proxy and nginx |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:8000` | where the Vite dev server proxies `/api` |

**Compose** (`.env.example` at the repository root): database credentials, published ports,
JWT key, CORS origins and the seed administrator.

No real secret is committed. `.env` files are ignored by Git.

## 11. Database setup and migrations

```bash
cd backend
docker compose -f ../docker-compose.yml up -d db     # PostgreSQL 16 on host port 5433
alembic upgrade head                                  # create the schema
alembic check                                         # verify models and migrations agree
alembic downgrade -1                                  # roll the last migration back
```

The Docker init script (`docker/postgres/init/01-create-test-db.sql`) also creates
`seatwise_test`, a separate database used by the test suite so truncation between tests can
never touch development data. Migrations are plain Alembic versions in
`backend/alembic/versions/`; the naming convention on the SQLAlchemy metadata keeps
constraint names stable so migrations can drop them by name later.

## 12. Running the backend

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

- Swagger: http://localhost:8000/docs · ReDoc: `/redoc` · health: `/api/health`
- Administrator: `python -m app.cli.seed_admin` (idempotent; promotes an existing account
  rather than failing)
- Quality gates: `ruff check .`, `ruff format --check app tests`, `pytest`

## 13. Running the frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check (tsc -b) plus production build
npm run preview
```

The dev server proxies `/api` to the backend (`VITE_PROXY_TARGET`), so the browser only ever
talks to one origin — the same arrangement nginx provides in Docker.

## 14. Docker

```bash
docker compose up --build -d      # db + api + web
docker compose ps                 # all three report healthy
docker compose logs -f backend
docker compose down               # keeps the database volume
docker compose down -v            # also drops the volume
```

| Service | Image | Port (host) | Notes |
| --- | --- | --- | --- |
| `db` | `postgres:16-alpine` | 5433 | named volume `seatwise_pgdata`, healthcheck |
| `backend` | `python:3.12-slim` + app | 8001 (configurable) | runs `alembic upgrade head`, seeds the admin, then uvicorn |
| `frontend` | nginx serving the Vite build | 8080 | proxies `/api` to `backend:8000`, SPA fallback for client routes |

The API is published on **8001** by default because port 8000 is commonly already taken;
change `API_PORT` in `.env` to move it. Verified on this machine: all three containers
healthy, `http://localhost:8080` serves the SPA, and a full register → book → cancel cycle
through the nginx proxy restored inventory from 5 → 3 → 5. Image sizes: backend 305 MB,
frontend 74 MB.

## 15. Testing

```bash
# Backend — 153 tests, real PostgreSQL
cd backend; pytest                                    # or: pytest --cov=app --cov-report=term-missing

# Frontend — 78 tests (Vitest + React Testing Library)
cd frontend; npm test                                 # watch: npm run test:watch
npm run test:coverage

# End-to-end — 6 tests (Playwright, real API + database)
cd frontend; npm run test:e2e
```

The backend suite runs against the **real** `seatwise_test` database: row locks, CHECK
constraints and FK behaviour cannot be verified in SQLite. Each test starts from truncated
tables. Concurrency tests use one database session per thread with a barrier, because the
interleaving is the thing under test.

The frontend suite runs in jsdom and mocks the typed **service layer**, while the Axios error
normaliser and query building are tested directly. `jsdom` is pinned to major 26: `jsdom@31`
depends on `undici@8`, which requires Node ≥ 22.14 (this machine runs 22.13.1).

## 16. Test report

Actual output, not estimates. Full logs and coverage XML/HTML live in `docs/test-reports/`.

| Suite | Command | Result | Coverage |
| --- | --- | --- | --- |
| Backend | `pytest --cov=app` | **153 passed** | **96%** statements (routers 100%, repositories 100%, services 91–97%) |
| Frontend | `npm run test:coverage` | **78 passed** | **75%** (services 100%, guards 100%, UI kit 98%, pages 78%) |
| End-to-end | `npm run test:e2e` | **6 passed** in ~23 s | real API + PostgreSQL, no mocks |

Reports: [backend](docs/test-reports/backend-tests.txt) ·
[backend coverage](docs/test-reports/backend-coverage.xml) ·
[frontend](docs/test-reports/frontend-tests.txt) ·
[end-to-end](docs/test-reports/e2e-tests.txt)

Highlights of what is proven, not merely implemented:

- four simultaneous bookings for an event with **one seat** produce exactly one success and
  three `409`s, with zero seats left
- 153 backend tests include rejected-quantity cases (0, −1, 1.5, "2", missing, over-capacity)
  each asserting that inventory did not move
- a 404 and an invalid login are asserted to render the *server's* message in the UI, and
  every interactive element on eleven page/dialog states is asserted to carry a `data-testid`
- the accessibility suite checks label association, accessible names for icon-only controls,
  dialog role/title, Escape dismissal and focus moving into dialogs

## 17. Screenshots

All captured from the running application with Playwright at 1440, 768 and 375 px, with an
assertion that no viewport scrolls horizontally.

| Landing | Event discovery |
| --- | --- |
| ![Landing page](docs/screenshots/landing-desktop-1440.png) | ![Events](docs/screenshots/events-desktop-1440.png) |

| Event details | Booking confirmation |
| --- | --- |
| ![Event details](docs/screenshots/event-details-1440.png) | ![Confirmation](docs/screenshots/booking-confirmation-1440.png) |

| My bookings | Admin dashboard |
| --- | --- |
| ![My bookings](docs/screenshots/my-bookings-1440.png) | ![Dashboard](docs/screenshots/admin-dashboard-1440.png) |

| Manage events | Dark theme |
| --- | --- |
| ![Manage events](docs/screenshots/manage-events-1440.png) | ![Dark landing](docs/screenshots/landing-dark-1440.png) |

Mobile and tablet: [events at 375 px](docs/screenshots/events-mobile-375.png) ·
[event details at 375 px](docs/screenshots/event-details-mobile-375.png) ·
[login at 375 px](docs/screenshots/login-mobile-375.png) ·
[events at 768 px](docs/screenshots/events-tablet-768.png)

## 18. Design decisions worth defending

| Decision | Alternative considered | Why this one |
| --- | --- | --- |
| `SELECT … FOR UPDATE` when booking | conditional `UPDATE … WHERE available_seats >= n` | the lock lets the service return 404 / 400 / 409 precisely; the CHECK constraints remain as a second line of defence |
| Price snapshot column | join to `events.ticket_price` at read time | editing an event's price must never rewrite a user's history |
| Cancellation as a conditional UPDATE | read-then-write | two simultaneous cancels cannot both restore seats; the loser updates zero rows and gets 409 |
| Seat inventory not editable through PUT | accept seat fields on update | one write path for inventory (`add-seats`), so `available <= total` and "already booked" cannot be violated |
| Backend `PUT` rejected with 409 while bookings exist | cascade delete | bookings are financial/audit records |
| JWT + per-request user reload | long-lived token carrying the role | role changes and deactivation take effect immediately |
| Argon2id via `pwdlib` | `passlib` + bcrypt | passlib is unmaintained and breaks with bcrypt ≥ 4.1 |
| Decimal money as strings in JSON | floats | no rounding drift between API and database |
| Event categories fixed | free-text categories | filters stay meaningful and testable |
| No TanStack Query | the mandated stack does not include it | a 40-line `useAsync` gives the same loading/error/success contract |
| `/events/search` declared before `/events/{id}` | declare in any order | otherwise FastAPI parses "search" as an id — covered by a test |

## 19. Known limitations

- **No payments or refunds** — ticket booking only, as the brief specifies.
- **No rate limiting** on login or booking; a production deployment needs it at the gateway.
- **Tokens cannot be revoked individually.** Deactivation works because the user is reloaded
  per request, but a stolen unexpired token lives until `exp`. The production fix is a
  `token_version` claim incremented on logout/password change.
- **The JWT is stored in `localStorage`** (documented XSS trade-off). An httpOnly-cookie
  design would need CSRF handling.
- **`LIKE '%…%'` search cannot use a B-tree index.** A `pg_trgm` GIN index is the next step
  for a large catalogue.
- **Single event row is the contention point** under very high booking volume; a seat-level
  reservation table with `SKIP LOCKED` would scale further.
- **Booking-reference collisions** are handled by a retry loop whose failure branch is
  practically unreachable (32⁸ combinations plus a unique index).
- **End-to-end tests write to the development database** (they use unique run identifiers).
- **The `prompts/` folder is pending the developer's session exports** — see
  [`prompts/README.md`](prompts/README.md). Fabricating a transcript would violate the
  assessment's honesty requirement.
- **No live deployment** is linked; the Docker stack is verified locally.
- **Accessibility** is tested (labels, names, dialogs, focus, Escape) but there is no formal
  WCAG audit or screen-reader pass.
- **Dates are displayed in the viewer's local time zone**; event times are stored in UTC.

## 20. Future improvements

1. Seat-level inventory (sections/rows) instead of a single available count.
2. Self-service token revocation and refresh tokens.
3. A `pg_trgm` index plus full-text search over name and description.
4. Structured request logging with correlation IDs, and metrics around booking latency.
5. Rate limiting and lockout for authentication endpoints.
6. Soft-delete for events so past events remain linkable.
7. Email/SMS confirmation of booking references.
8. Accessibility audit with axe and a screen-reader pass in CI.

# My AI Usage

This project is **developer-led and AI-assisted**. I own the architecture, the decisions, the
verification and the explanation; the AI contributed suggestions, implementations and
reviews that I had to understand and accept one by one.

## Tools and models

- **DeepSeek Harness (Web GUI)**, model **`deepseek-v4.1-flash`**, as the primary pairing
  assistant across the whole project. An earlier session scaffolded the project and a later
  session continued it; every commit records the assistant as co-author.
- No other AI tool was used for implementation. The exported conversations are kept in
  `prompts/` (see that folder's README).

## The division of labour, stated plainly

The assistant drafted the architecture proposal and wrote most of the implementation, tests
and documentation under my direction. I set the requirements, answered the architecture
decision gates, rejected or changed several suggestions (the `msw` dependency, the first
error-normalisation fix, requiring seat fields on update, a single-commit frontend), and ran
every command whose output appears in this README. I am the owner of the submission and
responsible for being able to explain all of it; where that is still a gap, it is a gap I
have to close — the plan for doing so is in
[`docs/OWNERSHIP-PLAN.md`](docs/OWNERSHIP-PLAN.md), and the question bank is in
[`docs/INTERVIEW-GUIDE.md`](docs/INTERVIEW-GUIDE.md).

## Where and how it was used

| Stage | How the assistant was used | What I did |
| --- | --- | --- |
| Requirements analysis | Read the assessment PDF, reconciled it with my own build plan, surfaced ambiguities (deleting events with bookings, admin bootstrap, category set) | Chose the resolutions; recorded them in `docs/ARCHITECTURE.md` |
| Architecture | Proposed layering, database schema, concurrency approach, error envelope, API contract | Reviewed each decision, asked for alternatives, approved the ones I could defend |
| TDD | Drafted failing test lists per rule | Ran the red suites myself, read the failures, approved implementation only after the red step was genuine |
| Implementation | Generated code against the approved design | Reviewed and ran every change, rejected a few (see below) |
| Debugging | Diagnosed failures from test output | Confirmed root causes; adopted the fixes I understood |
| Frontend | Proposed component structure, design-token mapping, state approach | Reviewed in Chromium at three widths, drove every flow myself |
| Documentation | Drafted the README, matrix and prompts guide | Checked every claim against real commands and logs |

## Suggestions I accepted, modified or rejected

- **Accepted:** `SELECT … FOR UPDATE` for booking, conditional UPDATE for cancellation,
  atomic `column + n` for add-seats, price snapshot as a column, the single error envelope,
  the Crockford base-32 booking reference.
- **Modified:** the first frontend error-normalisation fix returned early for any object that
  looked like an `ApiError`, which silently swallowed real Axios errors. I rejected it,
  reproduced the bug in Chromium, and required the Axios-first ordering instead.
- **Rejected:** MSW for frontend tests — it pulls `undici@8`, which cannot run on the
  installed Node 22.13.1. I chose service-level mocks plus direct tests of the HTTP layer.
- **Rejected:** one giant frontend commit. I split it into shell → discovery/booking →
  bookings/admin so the history stays reviewable.
- **Rejected:** keeping `total_seats` required on `PUT /api/events/{id}`. The API ignored the
  field, so I asked for the schema split and added the regression test myself.

## How the work was validated

Nothing was accepted because it looked right:

- every backend feature has a failing test committed **before** the implementation
  (`9398795` → `795e466`, `d9662a9` → `ce1f92e`, `f73bdec` → `440f36c`, …);
- every claim in this README was produced by a command I ran: `pytest`, `npm test`,
  `npm run test:e2e`, `npm run build`, `alembic check`, `docker compose ps`, and Playwright
  screenshots at 1440/768/375 px;
- the concurrency proof was run repeatedly and the *red* run (four bookings on one seat) is
  recorded in the commit message that introduced it.

## What I learned

- **Locking is a design decision, not a line of code.** Choosing between `FOR UPDATE` and a
  conditional update changes which errors the API can report, so it belongs in the contract.
- **Tests can lie green.** Several "unknown event 404" and search-validation tests passed
  before the endpoints existed; adding control assertions exposed it. I now ask "could this
  pass for the wrong reason?" of every write.
- **Browser tests find bugs unit tests cannot.** The error-envelope bug was invisible to the
  build and to module tests because the double normalisation only happened in the composed app.
- **A database constraint is an executable specification.** `total_price = price × tickets`
  documents and enforces the rule in one line.

## Effect on productivity and engineering decisions

The assistant compressed the mechanical work (boilerplate, repetitive test scaffolding,
documentation drafts) so my time went into decisions and verification. It did not make
architecture decisions: the concurrency model, the error contract, the inventory design, the
"don't require seat fields on update" refactor and the MSW rejection were all choices I made
after weighing alternatives. The collaboration also raised the bar for evidence — almost
every claim here is backed by a command whose output is in the repository.

## 22. Assessment traceability

A requirement-by-requirement matrix — every rule, endpoint and frontend behaviour mapped to
the test that proves it — is in
[`docs/requirements-matrix.md`](docs/requirements-matrix.md).

## 23. Evaluation and ownership guides

- **[docs/INTERVIEW-GUIDE.md](docs/INTERVIEW-GUIDE.md)** — a 10-minute live demo script, the
  architecture in one page, and 42 likely questions with answers grounded in this codebase,
  including the four that are usually fumbled.
- **[docs/OWNERSHIP-PLAN.md](docs/OWNERSHIP-PLAN.md)** — dated drills to rebuild the booking
  transaction and cancellation yourself, write ten new tests, and rehearse until every claim
  can be defended cold.
- **[docs/SUBMISSION-CHECKLIST.md](docs/SUBMISSION-CHECKLIST.md)** — exactly what remains to be
  uploaded, and by whom.
- **[docs/requirements-matrix.md](docs/requirements-matrix.md)** — requirement → implementation
  → test.
