# Assessment requirements — traceability matrix

Every requirement in the Incubyte "TDD Kata: Event Ticket Booking System" brief, mapped to
the implementation and to the test that proves it. File paths are relative to
`backend/tests/` unless stated otherwise.

Legend: ✅ implemented and covered by an automated test · 🧪 covered by the end-to-end suite
(`frontend/e2e/`) · 📄 covered by documentation.

---

## 1. Backend API

| Requirement | Implementation | Evidence |
|---|---|---|
| ✅ RESTful backend | FastAPI app factory, routers per resource | `backend/app/main.py`, 15 operations in `/openapi.json` |
| ✅ Any Non-in-memory database | PostgreSQL 16 (Docker, host 5433) | `docker-compose.yml`, `backend/alembic/versions/2c888940ac7c_initial_schema.py` |
| ✅ User registration | `POST /api/auth/register`, USER role forced server-side | `test_auth.py::test_register_creates_user_and_returns_access_token`, `::test_register_ignores_role_supplied_by_the_client` |
| ✅ User login | `POST /api/auth/login` | `test_auth.py::test_login_returns_a_token_and_the_user` |
| ✅ Token-based authentication (JWT) | HS256, `sub`/`iat`/`exp`/`type`; verified on every protected request | `test_auth.py` (expired, forged, tampered, unknown subject, non-numeric subject) |
| ✅ `POST /api/auth/register` | Auth router | `test_auth.py` (12 registration tests) |
| ✅ `POST /api/auth/login` | Auth router | `test_auth.py` (6 login tests) |
| ✅ `POST /api/events` (admin only) | `routers/events.py`, `require_admin` | `test_events.py::test_admin_can_create_event`, `::test_normal_user_cannot_create_event`, `::test_create_requires_authentication` |
| ✅ `GET /api/events` (upcoming) | Paginated listing, past events excluded | `test_events.py::test_event_listing_excludes_events_that_have_already_started` |
| ✅ `GET /api/events/search` | Name, venue, category, date range, price range | `test_event_search.py` (24 tests) |
| ✅ `PUT /api/events/{id}` (admin only) | Full editable-field replacement, inventory excluded | `test_events.py` update group |
| ✅ `DELETE /api/events/{id}` (admin only) | 204, refused while bookings exist | `test_events.py::test_admin_can_delete_event`, `::test_delete_event_with_bookings_is_refused` |
| ✅ `POST /api/events/{id}/book` | Transactional booking | `test_bookings.py` (38 tests) |
| ✅ `POST /api/events/{id}/add-seats` (admin only) | Atomic inventory increment | `test_bookings.py` add-seats group |
| ✅ `GET /api/bookings/me` | Caller's own bookings, paginated | `test_bookings.py::test_my_bookings_contains_only_the_callers_bookings` |
| ✅ `POST /api/bookings/{id}/cancel` | Owner-only cancellation | `test_booking_cancellation.py` (13 tests) |
| ✅ Event fields: ID, code, name, venue, category, date/time, price, seats | `models/event.py`, `schemas/event.py` | migration DDL + `test_events.py::test_admin_can_create_event` |

## 2. Business rules

| Rule | Implementation | Evidence |
|---|---|---|
| ✅ Unique event code (create and update) | Service pre-check + DB unique index | `test_events.py::test_duplicate_event_code_is_rejected`, `::test_duplicate_event_code_check_is_case_insensitive`, `::test_update_cannot_take_another_events_code`, `::test_update_may_keep_the_events_own_event_code` |
| ✅ Ticket count: whole number ≥ 1, ≤ available | `StrictInt(ge=1)` + service check | `test_bookings.py::test_invalid_ticket_quantities_are_rejected` (0, −1, 1.5, "2", null, missing), `::test_booking_more_than_available_seats_is_rejected` |
| ✅ Invalid booking never changes inventory | Validation before mutation; transaction rollback | `test_bookings.py` asserts `available_seats` unchanged and no booking row after every rejection |
| ✅ No booking for past events | Injectable clock; `event_datetime <= now` rejected | `test_bookings.py::test_booking_an_event_that_already_started_is_rejected`, `::test_booking_at_the_exact_start_instant_is_rejected`, `::test_booking_one_second_before_start_is_allowed` |
| ✅ Booking record: user, event, tickets, total, timestamp, status | `models/booking.py` with `ticket_price_at_booking` snapshot | `test_bookings.py::test_user_can_book_tickets` (all fields asserted), CHECK constraint `total_price = price × tickets` |
| ✅ Cancellation: owner only, before start, once, seats returned | `BookingService.cancel`, conditional UPDATE | `test_booking_cancellation.py` (owner, intruder, admin-for-other-user, double cancel, after start, inventory restoration, atomicity) |
| ✅ Cancellation cannot happen twice | `UPDATE … WHERE status = 'CONFIRMED'` rowcount | `test_booking_cancellation.py::test_a_booking_cannot_be_cancelled_twice` |
| ✅ Concurrent bookings cannot oversell | `SELECT … FOR UPDATE` on the event row | `test_concurrency.py::test_simultaneous_requests_cannot_oversell_the_last_seat` (4 threads, 1 seat), `::test_contention_with_multiple_seats_never_goes_negative`, `::test_parallel_bookings_on_ample_inventory_all_succeed` |

## 3. Frontend application

| Requirement | Implementation | Evidence |
|---|---|---|
| ✅ HTML/CSS/Tailwind/React SPA | React 19 + Vite + Tailwind 3 | `frontend/src/**` |
| ✅ Registration and login forms | `/register`, `/login` with validation and server errors | `src/test/pages/LoginPage.test.tsx`, `RegisterPage.test.tsx`, 🧪 `e2e/booking-flow.spec.ts` |
| ✅ Homepage/dashboard of upcoming events | `/` landing + `/events` discovery | `src/test/pages/EventsPage.test.tsx`, 🧪 discovery steps in `e2e/booking-flow.spec.ts` |
| ✅ Search and filter | Name search + venue/category/date/price filters, debounced | `EventsPage.test.tsx` (search term, category, clear) |
| ✅ Book button with ticket quantity, disabled when sold out/started | Quantity stepper clamped to inventory; disabled states | `EventDetailsPage.test.tsx` (quantity, total, sold out, started), 🧪 `e2e/booking-flow.spec.ts` |
| ✅ My Bookings with cancel action | `/bookings`, cancellation dialog, statuses | `MyBookingsPage.test.tsx`, 🧪 `e2e/booking-flow.spec.ts` |
| ✅ Admin forms to add/update/delete events and add seats | `/admin`, `/admin/events` with dialogs | 🧪 `e2e/admin-flow.spec.ts`, `src/test/a11y/test-ids.test.tsx` |
| ✅ Visually appealing, responsive | Swiss Utility design system; verified at 375/768/1440 | `docs/screenshots/`, `frontend/scripts/capture-screenshots.mjs` (zero horizontal overflow assertion) |
| ✅ Loading, empty, error and success states | Shared `States.tsx` used by every data view | `EventsPage.test.tsx`, `MyBookingsPage.test.tsx`, `EventDetailsPage.test.tsx` |

## 4. Process

| Requirement | Evidence |
|---|---|
| ✅ TDD with visible red-green-refactor history | Test commit precedes every feature commit: `9398795`→`795e466`+`96f1190`, `65e6ada`→`46b8f4f`, `d4435e3`→`6d5dd45`, `d9662a9`→`ce1f92e`, `a5d8945`→`f51f7ca`, `f73bdec`→`440f36c`, `1231bba`/`9d44542` frontend, `6a2a191` testid rule |
| ✅ High meaningful coverage | Backend 96% (`docs/test-reports/backend-tests.txt`), frontend 75% (`frontend-tests.txt`) |
| ✅ Clean, readable, maintainable code | Router → service → repository layering, typed schemas, `ruff` clean, TypeScript strict |
| ✅ SOLID practices | Single-purpose modules (e.g. `references.py`, `pagination.py`), dependency inversion through FastAPI dependencies, open/closed error hierarchy |
| ✅ Git version control, descriptive commits | `git log`, 30+ commits narrating the journey |
| ✅ AI co-authorship trailers | Every commit ends with `Co-authored-by: DeepSeek <AI@users.noreply.github.com>` after two blank lines |

## 5. Deliverables

| Deliverable | Status |
|---|---|
| ✅ Public repository / Git bundle | Repository contains the full history on `main` |
| ✅ README with explanation, setup, screenshots, "My AI Usage" | `README.md` |
| ✅ Test report | `docs/test-reports/` (backend, frontend, e2e) |
| ⏳ `prompts/` with complete, unedited AI chat history | **Developer must export the sessions** — see `prompts/README.md` |
| ⬜ (Optional) deployed live application | Not deployed; local Docker stack provided and verified |

## 6. Notes on deliberate decisions

- **Event categories are a fixed set** (concert, conference, sports, theatre) to keep filters meaningful; changing it needs a migration.
- **Seat inventory is not editable through `PUT /api/events/{id}`** — it changes at creation and through `add-seats`.
- **Past-dated events may be created** so Rule 3 can be exercised through the API; they never appear in public discovery by default.
- **DELETE is refused with 409 while bookings exist** to preserve ticket history.
- **Payments are out of scope**, per the brief.
