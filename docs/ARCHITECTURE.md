# Seatwise — Phase 1: Architecture Plan

**Status:** Approved and implemented. The four decisions in §14 were confirmed before
Phase 2 and the plan was followed through Phases 2–8; deviations made during delivery are
summarised in §16.
**Author of record:** the developer (project owner). This document is the AI-assisted
architecture proposal that the developer reviewed, challenged, and owns.

---

## 1. Repository inspection (facts, not assumptions)

Inspected on 2026-12-12.

| Check | Result |
| --- | --- |
| Workspace contents | Empty. No source, no config, no `.git`. |
| Git status | Workspace is **not** a repo, but `C:\Users\arjav` **is** a repo, so `git status` inside the workspace resolves to the home-directory repo. |
| Python | 3.12.4 (`C:\Program Files\Python312`) |
| Node / npm | v22.13.1 / 10.9.4 (pnpm not installed) |
| Docker | 29.6.2, daemon running, Linux containers, Compose v5.3.1 |
| PostgreSQL | Native **PostgreSQL 16** service (`postgresql-x64-16`) already listening on `5432`, `scram-sha-256` auth, credentials unknown. No `psql` on `PATH` (it lives in `C:\Program Files\PostgreSQL\16\bin`). |
| Network | npm registry reachable (PONG 475 ms), PyPI reachable |

**Consequences**

1. A fresh repository must be initialised inside this workspace immediately, otherwise
   every `git` command silently targets the home-directory repo and the "fresh
   repository" requirement is violated.
2. Port `5432` is occupied by a PostgreSQL instance we do not control and cannot
   authenticate against. Docker must publish Postgres on a **different host port (5433)**.
3. The project lives under OneDrive, which syncs `node_modules` / `.venv` / Docker build
   context. This is a performance and file-lock hazard (see §14).

---

## 2. Requirement reconciliation

The assessment PDF is the authority. The master prompt adds engineering and design
requirements on top of it. Where they differ, the assessment wins; the prompt is the
quality bar. Points that need an explicit decision rather than a silent assumption:

| # | Item | Assessment says | Prompt says | Proposed resolution |
| --- | --- | --- | --- | --- |
| 1 | Database | any persistent DB (Postgres/MySQL/SQLite) | PostgreSQL + Alembic | PostgreSQL 16 (Docker, port 5433) + Alembic. Real row locks are demonstrable. |
| 2 | Backend stack | Node / Python / Ruby | FastAPI + SQLAlchemy 2.0 | FastAPI, sync SQLAlchemy 2.0, psycopg 3. |
| 3 | Admin creation | no endpoint for role changes | admin-only endpoints required | Seeded admin via CLI script (`app/cli/seed_admin.py`). Role is **never** accepted from request bodies. |
| 4 | Frontend extras | "visually appealing, responsive" | full Swiss Utility system, dark mode, data-testids | Follow the prompt's design system; it is a superset. |
| 5 | Playwright | not required | "where practical" | Optional, Phase 7, time-boxed. |
| 6 | Git history | must show real Red→Green→Refactor | 24 suggested commits | Commits are created only as the work is genuinely done. |

**Scope boundary:** no payments, no seat maps, no email. The assessment explicitly puts
payments out of scope; the prompt repeats it.

---

## 3. System architecture

Three deployables, one repository.

```
Browser (React 19 SPA, Vite, Tailwind 3)
   │  HTTPS/JSON, Bearer JWT
   ▼
FastAPI application  ──────────────►  PostgreSQL 16
   routers → services → repositories → SQLAlchemy models
                                       (transactions, row locks,
                                        CHECK constraints, unique indexes)
```

**Backend layering (single responsibility per layer)**

| Layer | Owns | Must not |
| --- | --- | --- |
| `routers/` | HTTP shape, status codes, auth dependencies, OpenAPI docs | contain business rules or queries |
| `services/` | business rules, transaction boundaries, orchestration | know about HTTP or Pydantic request models |
| `repositories/` | SQLAlchemy queries, locking, persistence | enforce business rules |
| `models/` | table mapping, DB constraints | contain business logic |
| `schemas/` | validation, serialisation, OpenAPI contract | touch the session |

Request flow for a booking:

```
POST /api/events/{id}/book
 → require_user dependency (decode JWT, load user, check is_active)
 → BookTicketsRequest validation (tickets: StrictInt, ge=1)
 → booking_service.book_tickets(db, user, event_id, tickets)
     ├─ BEGIN
     ├─ SELECT event FOR UPDATE
     ├─ rule checks (exists, future, inventory)
     ├─ UPDATE available_seats
     ├─ INSERT booking (price snapshot, reference)
     └─ COMMIT
 → 201 BookingRead | domain error → mapped by exception handler
```

**Why services *and* repositories for three entities?** The prompt requires the
separation and it is defensible: the booking rules are the graded part of the kata, and
they read far better in a service than inside a route handler. The cost is thin pass-through
methods on simple reads; that is acceptable and is noted as a deliberate trade-off, not
over-engineering.

---

## 4. Database design

### 4.1 ERD

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
    EVENTS ||--o{ BOOKINGS : "is booked in"

    USERS {
        bigint   id PK
        varchar  full_name
        varchar  email UK
        varchar  password_hash
        varchar  role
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
        timestamptz created_at
        timestamptz updated_at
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
        varchar  status
        timestamptz cancelled_at
    }
```

### 4.2 Columns, types and constraints

**users**

| Column | Type | Constraint |
| --- | --- | --- |
| `id` | `BIGINT` identity | PK |
| `full_name` | `VARCHAR(120)` | NOT NULL, trimmed, 2..120 chars |
| `email` | `VARCHAR(254)` | NOT NULL, **UNIQUE**, stored lowercase |
| `password_hash` | `VARCHAR(255)` | NOT NULL, Argon2id |
| `role` | `VARCHAR(10)` | NOT NULL, `CHECK role IN ('USER','ADMIN')`, default `USER` |
| `is_active` | `BOOLEAN` | NOT NULL, default `true` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` |

**events**

| Column | Type | Constraint |
| --- | --- | --- |
| `id` | `BIGINT` identity | PK |
| `event_code` | `VARCHAR(32)` | NOT NULL, **UNIQUE**, normalised uppercase |
| `name` | `VARCHAR(200)` | NOT NULL |
| `description` | `TEXT` | NOT NULL |
| `venue` | `VARCHAR(200)` | NOT NULL |
| `category` | `VARCHAR(20)` | NOT NULL, `CHECK category IN ('concert','conference','sports','theatre')` |
| `event_datetime` | `TIMESTAMPTZ` | NOT NULL |
| `ticket_price` | `NUMERIC(10,2)` | NOT NULL, `CHECK ticket_price >= 0` |
| `total_seats` | `INTEGER` | NOT NULL, `CHECK total_seats > 0` |
| `available_seats` | `INTEGER` | NOT NULL, `CHECK available_seats >= 0`, `CHECK available_seats <= total_seats` |
| `image_url` | `VARCHAR(500)` | NULL |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL |

**bookings**

| Column | Type | Constraint |
| --- | --- | --- |
| `id` | `BIGINT` identity | PK |
| `booking_reference` | `VARCHAR(20)` | NOT NULL, **UNIQUE**, `SW-XXXXXXXX` |
| `user_id` | `BIGINT` | NOT NULL, FK → `users.id`, `ON DELETE RESTRICT` |
| `event_id` | `BIGINT` | NOT NULL, FK → `events.id`, `ON DELETE RESTRICT`, indexed |
| `tickets` | `INTEGER` | NOT NULL, `CHECK tickets >= 1` |
| `ticket_price_at_booking` | `NUMERIC(10,2)` | NOT NULL, `CHECK >= 0` |
| `total_price` | `NUMERIC(10,2)` | NOT NULL, `CHECK total_price = ticket_price_at_booking * tickets` |
| `booking_datetime` | `TIMESTAMPTZ` | NOT NULL |
| `status` | `VARCHAR(10)` | NOT NULL, `CHECK status IN ('CONFIRMED','CANCELLED')` |
| `cancelled_at` | `TIMESTAMPTZ` | NULL, `CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))` |

**Indexes**

- `users(email)` unique — login lookup.
- `events(event_code)` unique — Rule 1.
- `events(event_datetime)` — upcoming list and date-range filter.
- `events(category)` — category filter.
- `bookings(booking_reference)` unique — confirmation lookup.
- `bookings(user_id, booking_datetime DESC)` — "My Bookings".
- `bookings(event_id)` — FK support and per-event history.

### 4.3 Design decisions worth defending

| Decision | Rationale | Alternative rejected |
| --- | --- | --- |
| `NUMERIC(10,2)` for money, `Decimal` in Python | exact arithmetic; `total_price = price × tickets` is an enforceable DB invariant | `float` introduces 0.01 errors; `INTEGER` cents complicates the API contract |
| `TIMESTAMPTZ` everywhere, UTC in DB | Rule 3 depends on unambiguous instants; the browser renders local time | naive timestamps silently break across DST |
| Price snapshot column | historical bookings must survive price edits | joining to `events.ticket_price` rewrites history |
| Availability lives on `events` (`total_seats`, `available_seats`) | single hot row, easy to lock and to CHECK | summing bookings per read is slower and cannot express "seats added" |
| `CHECK available_seats <= total_seats` | last line of defence against double-restore or bad seat additions | trusting application code only |
| `ON DELETE RESTRICT` for bookings' FKs | deleting an event must not erase sales history | `CASCADE` destroys audit data |
| Booking reference generated in the service, unique index + retry | human-readable IDs (`SW-7K3M9QX2`) are quotable in support | sequential `id` leaks volume and is guessable |
| Inventory is **not** editable through `PUT /api/events/{id}` | prevents `total_seats < booked` invariant violations; seat changes go through the audited `add-seats` endpoint | accepting seat fields in PUT needs extra cross-checking and creates two write paths |

---

## 5. Concurrency and transaction design

### 5.1 Booking (Rule 7)

```
BEGIN
SELECT ... FROM events WHERE id = :id FOR UPDATE      -- blocks concurrent bookers
  ├─ not found            → 404
  ├─ event_datetime <= now → 400 (Rule 3)
  ├─ available_seats < n  → 409 (Rule 2)
UPDATE events SET available_seats = available_seats - :n
INSERT INTO bookings (...)                             -- price snapshot from the locked row
COMMIT
```

`SELECT … FOR UPDATE` serialises bookers on the event row, so the read-check-write sequence
cannot interleave. The `CHECK (available_seats >= 0)` constraint is the second line of
defence: even a buggy code path fails loudly with an integrity error instead of overselling.

**Alternative considered:** a single conditional statement,
`UPDATE events SET available_seats = available_seats - :n WHERE id = :id AND available_seats >= :n RETURNING ...`.
It is lock-free and also correct, but on failure it cannot distinguish 404 / past event /
insufficient stock from one rowcount, so it needs a follow-up read anyway. `FOR UPDATE` is
chosen for readable, precisely-classified errors; the conditional-update variant is a good
answer to "how else could you do it?" in the interview.

### 5.2 Cancellation (Rule 5)

```
BEGIN
SELECT booking (no lock) → 404 / 403 (not owner) / 409 (already cancelled) / 400 (event started)
UPDATE bookings SET status='CANCELLED', cancelled_at=:now
  WHERE id=:id AND status='CONFIRMED' RETURNING tickets    -- conditional ⇒ no double cancel
UPDATE events SET available_seats = available_seats + :tickets WHERE id=:event_id
COMMIT
```

The conditional `UPDATE … WHERE status='CONFIRMED'` makes double cancellation impossible even
under two simultaneous requests: the loser sees `rowcount = 0` and gets `409`. Both writes
share one transaction, so a failure after the booking update rolls the seats back too.

**Lock ordering:** bookings lock the event row; cancellations lock the booking row then the
event row. A booking transaction never waits on an existing booking row, so no cycle exists.

### 5.3 Add seats (Rule 6)

One atomic statement inside a transaction:

```sql
UPDATE events
   SET total_seats = total_seats + :n,
       available_seats = available_seats + :n
 WHERE id = :id
RETURNING ...
```

`CHECK available_seats <= total_seats` still holds because both sides move by `n`.

### 5.4 Time

"Past" is evaluated against an injectable `Clock` (`app/core/clock.py`) rather than
`datetime.now()` scattered through the code. Tests can freeze time deterministically without
monkey-patching the standard library.

---

## 6. API contract

Base path `/api`. All bodies JSON. Auth via `Authorization: Bearer <jwt>`.

| # | Method & path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| 1 | `POST /api/auth/register` | public | `{full_name, email, password}` | `201` user + token | `409` email exists, `422` invalid |
| 2 | `POST /api/auth/login` | public | `{email, password}` | `200` token + user | `401` bad credentials, `403` inactive |
| 3 | `GET /api/auth/me` | user | — | `200` user | `401` |
| 4 | `POST /api/events` | admin | event fields | `201` event | `403`, `409` duplicate code, `422` |
| 5 | `GET /api/events` | public | `?page&page_size&include_past` | `200` paged upcoming | `422` bad paging |
| 6 | `GET /api/events/search` | public | `?name&venue&category&date_from&date_to&min_price&max_price&include_past&page&page_size` | `200` paged | `422` bad range |
| 7 | `GET /api/events/{id}` | public | — | `200` event | `404` |
| 8 | `PUT /api/events/{id}` | admin | full event (no seat fields) | `200` event | `403`, `404`, `409` duplicate code, `422` |
| 9 | `DELETE /api/events/{id}` | admin | — | `204` | `403`, `404`, `409` has bookings |
| 10 | `POST /api/events/{id}/book` | user | `{tickets}` | `201` booking | `400` past event, `404`, `409` insufficient seats, `422` bad quantity |
| 11 | `POST /api/events/{id}/add-seats` | admin | `{seats}` | `200` event | `403`, `404`, `422` |
| 12 | `GET /api/bookings/me` | user | `?page&page_size` | `200` paged own bookings | `401` |
| 13 | `POST /api/bookings/{id}/cancel` | owner | — | `200` booking | `403`, `404`, `400` started, `409` cancelled |

**Route-ordering note:** `/api/events/search` must be declared **before** `/api/events/{event_id}`
in the router, otherwise FastAPI treats `search` as an event id. This is a classic bug and a
likely evaluator question.

**List envelope** (consistent for events, search, bookings):

```json
{ "items": [], "total": 0, "page": 1, "page_size": 20 }
```

**Error envelope** (every non-2xx, including 422):

```json
{ "error": { "code": "INSUFFICIENT_SEATS",
             "message": "Only 3 seats remain for this event.",
             "details": { "available_seats": 3 } } }
```

Deterministic `code` values are what the frontend branches on; `message` is human-readable.

**Status-code policy** — chosen once, applied everywhere:

| Situation | Code |
| --- | --- |
| missing/invalid/expired token | `401` + `WWW-Authenticate: Bearer` |
| authenticated but not allowed (non-admin, not owner) | `403` |
| unknown resource | `404` |
| business rule violation (past event, has bookings, already cancelled) | `400` / `409` per table above |
| duplicate natural key / lost inventory race | `409` |
| schema validation (quantity 0, −1, 1.5, missing) | `422` |

`HTTPBearer(auto_error=False)` is used so a missing token yields `401`, not FastAPI's default `403`.

---

## 7. Authentication and authorisation

| Topic | Decision |
| --- | --- |
| Password hashing | **Argon2id** via `pwdlib[argon2]`. `passlib` is unmaintained and breaks with bcrypt ≥ 4.1 — a real interview talking point. |
| Token | JWT HS256 via PyJWT: `sub` = user id, `iat`, `exp` (+60 min), `type: "access"`. |
| Secret | `JWT_SECRET_KEY` from env, validated at startup (min 32 chars, refuses the example value in production). Fail fast, never default silently. |
| Identity resolution | Every request decodes the token **and reloads the user from the DB**, so deactivation and role changes take effect immediately. |
| Role | Read from `users.role` only. No endpoint accepts a role from the client; registration always creates `USER`. |
| Ownership | Cancellation filters by `booking.user_id == current_user.id` in the service, after a 404/403 distinction. |
| Admin bootstrap | `python -m app.cli.seed_admin` (idempotent, reads env). |
| Frontend storage | Bearer token in `localStorage` (documented XSS trade-off) — see §15, Q4. |

---

## 8. Frontend architecture

```
src/
  components/{layout,events,bookings,admin,auth,common,ui}
  pages/{LandingPage,EventsPage,EventDetailsPage,MyBookingsPage,
         AdminDashboardPage,ManageEventsPage,NotFoundPage}
  context/AuthContext.tsx      token + user + login/register/logout
  hooks/{useAsync,useEvents,useBookings,useDebounce,useMediaQuery}
  services/{api,authService,eventService,bookingService}
  types/  routes/  utils/
```

| Concern | Decision |
| --- | --- |
| Data fetching | No TanStack Query (not in the mandated stack). A small `useAsync` hook wraps Axios and exposes `{data, loading, error, refetch}` — every view gets loading / empty / error / success for free. |
| Auth state | `AuthContext` persists to `localStorage`, bootstraps via `GET /api/auth/me`, exposes `isAuthenticated`, `isAdmin`. |
| Route protection | `<RequireAuth>` / `<RequireAdmin>` wrappers with `returnTo` redirect. The backend stays the authority. |
| API errors | Axios interceptor unwraps `error.error.message`, forces logout on `401`, surfaces `409`/`403` inline. |
| Booking confirmation | Inline confirmation panel + toast on `EventDetailsPage` (reference, event, tickets, unit price, total, date, status) with a link to My Bookings — no extra endpoint, no dead end. |
| Booking button | Disabled when sold out or already started; still validated server-side. |
| Design system | CSS variables from the brief in `index.css`; Tailwind maps them to semantic tokens; Manrope / Inter / JetBrains Mono; `rounded-xl` cards, `rounded-md` controls; status colours only via `status-{info,success,warning,danger}`. |
| Testability | `data-testid` on every interactive element and every state container (e.g. `events-loading`, `booking-error`). |

---

## 9. Testing strategy

**Backend (Pytest + httpx + real PostgreSQL)**

| Group | Representative tests |
| --- | --- |
| Auth | register, duplicate email, invalid email, missing fields, login ok/bad, expired & tampered JWT, no token, user hitting admin route |
| Events | admin create, user forbidden, duplicate code on create **and** update, update keeps own code, delete, delete-with-bookings, upcoming excludes past, search name/venue, category/date/price filters, bad ranges |
| Booking | 1 and many tickets, 0 / −1 / 1.5 / missing / > available, inventory unchanged on every rejection, past event, total price, price snapshot survives a price change, seats decrease |
| Cancellation | owner ok, non-owner 403, started event 400, double cancel 409, seats restored, rollback leaves both untouched |
| Add seats | admin ok, user 403, 0 / −5 rejected, availability and total both grow |
| Concurrency | two threads, barrier-synchronised, separate sessions, one seat left → exactly one 201, one 409, `available_seats = 0`, both rows consistent |

**Isolation:** each test runs against a real Postgres test database with `TRUNCATE … RESTART IDENTITY CASCADE`
between tests. Chosen over the savepoint/rollback pattern because concurrency tests need
genuinely independent sessions, and over SQLite because SQLite does not implement
`SELECT … FOR UPDATE` semantics, which would make Rule 7 untestable.

**Frontend (Vitest + React Testing Library + MSW):** register/login forms and validation,
auth state and route guards, event listing with loading/empty/error, filters and clear,
quantity selection and total, confirmation panel, My Bookings and cancellation, admin
controls hidden for users, add/edit/delete dialogs.

**E2E (Playwright, optional):** register → browse → book → cancel → admin adds seats.

Every reported result is a command that was actually run; coverage is reported from
`pytest --cov` and `vitest --coverage`, never asserted from memory.

---

## 10. TDD plan and commit map

Each backend feature is committed as **test first (red), then implementation (green), then
cleanup (refactor)** — the history itself is the evidence.

| Phase | Commits (real work only) |
| --- | --- |
| 2 | `chore: initialize Seatwise project structure`, `chore: add docker and environment configuration` |
| 3 | `test: add initial authentication test cases` → `feat: implement user registration` → `feat: implement JWT login and authorization` |
| 4 | `test: add event management test cases` → `feat: implement event management endpoints` → `test: add event search and filtering tests` → `feat: implement event search and filters` |
| 5 | `test: add booking business rule tests` → `feat: implement transactional ticket booking` → `test: add cancellation and inventory restoration tests` → `feat: implement booking cancellation` → `test: add concurrent booking tests` → `feat: protect event inventory against overselling` |
| 6 | shell → discovery → auth UI → booking workflow → My Bookings → admin |
| 7 | frontend tests, integration, QA |
| 8 | `docs: add setup instructions and AI usage documentation`, screenshots, test report, `prompts/` |

AI-assisted commits end with two blank lines then
`Co-authored-by: DeepSeek <AI@users.noreply.github.com>` (the format the assessment prescribes).

---

## 11. Environment and Docker

```
.env (backend)                .env (frontend)
DATABASE_URL=postgresql+psycopg://seatwise:seatwise@localhost:5433/seatwise
JWT_SECRET_KEY=…              VITE_API_BASE_URL=http://localhost:8000/api
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=http://localhost:5173
```

`docker-compose.yml`: `db` (postgres:16-alpine, host 5433, named volume, healthcheck),
`backend` (uvicorn on 8000, waits for `db`, runs `alembic upgrade head`), `frontend`
(multi-stage Vite build behind nginx, `/api` proxied to `backend`, so no CORS in prod).
Local development without Docker stays first-class: `uvicorn app.main:app --reload` plus
`npm run dev` with a Vite proxy.

---

## 12. Definition-of-done traceability

Assessment checklist → where it is satisfied: unique code (§4.2 UNIQUE + Rule 1 tests),
quantity rules (§6 #10 + §9), no past events (§5.4), booking record (§4.2), cancellation
(§5.2), add seats (§5.3), concurrency (§5.1 + §9), TDD (§10), AI transparency (§10, README,
`prompts/`), test report (§9). Nothing in the PDF is left unmapped.

---

## 13. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Home directory is a Git repo | commits land in the wrong repo | `git init -b main` in the workspace before any commit (done at Phase 2 start) |
| OneDrive syncs `node_modules`/`.venv` | slow installs, file locks, `.git` corruption | `.gitignore`; recommend moving the project to `C:\dev\seatwise`; pause OneDrive sync during work |
| Port 5432 already used, password unknown | cannot use host Postgres | Docker Postgres on 5433 |
| SQLite fallback temptation | Rule 7 untestable (no row locks) | tests are Postgres-only, documented |
| `passlib` + bcrypt incompatibility | login breaks after dependency updates | Argon2id via `pwdlib` |
| Route order `/search` vs `/{id}` | 422 on search | `/search` declared first, covered by a test |
| Clock skew / naive datetimes | Rule 3 flaky | `TIMESTAMPTZ` + injectable `Clock` |
| Docker build time on Windows | slow feedback | run tests natively against Dockerised `db` only |

---

## 14. Decisions confirmed by the developer

| # | Decision | Confirmed choice | Consequence |
| --- | --- | --- | --- |
| 1 | Dev/test database | **Docker `postgres:16` on host port 5433** | host PG16 on 5432 is untouched; tests always run against real row locks |
| 2 | SQLAlchemy style | **Sync + psycopg 3** | endpoints are `def`; FastAPI's threadpool provides real concurrency; `ThreadPoolExecutor` + barrier yields a genuine Rule 7 test |
| 3 | DELETE with existing bookings | **409 Conflict, refuse** | booking history is never destroyed; the rule is documented and tested |
| 4 | Token storage | **`localStorage`** | listed under Known limitations in the README (XSS exposure, mitigated by React escaping and no `dangerouslySetInnerHTML`) |

No open architecture questions remain for Phase 2.

---

## 15. What Phase 2 will produce

Repository initialised on `main`, `backend/` and `frontend/` skeletons that boot, Docker
Compose with Postgres on 5433, Alembic configured with the initial migration, `.env.example`
files, a seeded admin, `.gitignore`, and the first two commits. Then Phase 3 begins with
**failing** auth tests.

---

## 16. Delivered deviations from this plan

| Plan | Delivered | Reason |
| --- | --- | --- |
| 13 endpoints | 15 (added `GET /api/auth/me` and `GET /api/admin/stats`) | session restoration without trusting a cached user; dashboard totals that no user-scoped endpoint exposes |
| `EventUpdate` required `total_seats` | `EventBase` split so updates omit it | the field was ignored by the service, so requiring it made clients send meaningless data |
| MSW for frontend tests | typed service mocks plus direct HTTP-layer tests | `msw` pulls `undici@8`, which needs Node = 22.14; this machine runs 22.13.1 |
| `AuthModal` component | dedicated `/login` and `/register` pages | deep-linkable `returnTo`, simpler focus management, easier to test |
| Frontend committed as six milestones | shell ? discovery/booking ? bookings/admin (three commits, plus a fix) | each commit is independently buildable and reviewable |
