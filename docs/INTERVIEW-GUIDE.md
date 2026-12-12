# Technical evaluation guide

Everything a mentor is likely to ask about **this** codebase, with answers grounded in files
and tests that exist. Read it once end to end, then use section 4 to rehearse out loud.

> **Rule for the interview:** never claim more than you can demonstrate. If asked about
> payments, rate limiting or deployment: "not implemented — here is why it was out of scope
> and how I would add it." That answer earns more credit than a bluff.

---

## 1. The 60-second pitch

> "Seatwise is a ticket-booking platform built as a TDD kata. The interesting part is
> inventory: two people can press *Book* at the same instant, and the system must sell the
> last seat exactly once. I built a FastAPI backend with SQLAlchemy 2.0 and PostgreSQL 16,
> and a React 19 frontend. The booking path takes a row lock on the event with
> `SELECT … FOR UPDATE`, checks availability, snapshots the price, writes the booking and
> decrements seats in one transaction — and the database also enforces that inventory can
> never go negative and that `total_price = price × tickets`. There are 153 backend tests,
> 78 frontend tests and 6 Playwright end-to-end tests; the concurrency test races four
> threads for one seat and asserts exactly one success. The Git history shows the
> red-green-refactor cycles and credits the AI assistant on every commit."

## 2. Live demo script (10 minutes)

**Before you start:** `docker compose up -d` then open `http://localhost:8080` and
`http://localhost:8001/docs`. Have the repository open in an editor and a terminal at the
repo root.

| Minute | Do | Say |
| --- | --- | --- |
| 0–1 | Show `http://localhost:8000/docs`, scroll the endpoint list | "15 endpoints; auth, events, bookings, admin stats; every one has request/response schemas and documented status codes." |
| 1–3 | Log in as the demo user, search "jazz", filter category, open an event, change quantity, book | "Filters are debounced and sent to `/events/search`; the total is computed from the decimal price; the server re-checks availability on submit, so a stale UI can't oversell." |
| 3–4 | Show the confirmation panel, then My bookings | "The reference is Crockford base-32 so 1/I and 0/O can't be confused. Cancelled bookings stay in the list with their timestamp." |
| 4–5 | Cancel a booking, then show the event's seat count restored | "Cancellation is a conditional update — `WHERE status = 'CONFIRMED'` — so two concurrent cancels can't restore seats twice." |
| 5–7 | Log out, log in as admin, dashboard, create event, add seats, edit, delete | "Dashboard totals come from `/api/admin/stats`. Inventory is never edited through the update form — it has its own audited endpoint." |
| 7–9 | Run `pytest tests/test_concurrency.py -v` | "Four threads released by a barrier, one seat: exactly one 201, three 409s, seats 0." Open `test_concurrency.py` and point at the barrier. |
| 9–10 | `git log --oneline` | "Test commits come before feature commits throughout. Every commit credits the AI assistant, because the brief requires that transparency." |

## 3. Architecture in one page

```
Browser (React 19 + TypeScript) ── Axios ──► FastAPI routes
                                              │  (auth dependency → DB user)
                                              ▼
                                          services  (rules + transaction)
                                              │
                                              ▼
                                        repositories (SQL + locking)
                                              │
                                              ▼
                                        PostgreSQL 16
```

**The booking path, in order** (`backend/app/services/booking_service.py`,
`backend/app/repositories/event_repository.py`):

1. JWT decoded, user reloaded from the database (deactivated users are refused).
2. `BookingCreate` validates `tickets` as a `StrictInt` ≥ 1 (so `1.5` and `"2"` are 422s).
3. `EventRepository.get_for_update()` runs `SELECT … FOR UPDATE` — concurrent bookers queue.
4. Event started? → 400 `EVENT_ALREADY_STARTED`.
5. Enough seats? → 409 `INSUFFICIENT_SEATS` with `available_seats` in `details`.
6. Price snapshotted, `available_seats -= tickets`, booking inserted, **one commit**.
7. The authenticated user's identity comes from the token's `sub`, never from the request body.

## 4. Rehearsal: the questions you will actually be asked

Answer out loud, in your own words, before reading the answer.

### Authentication and authorisation

**1. Walk me through what happens when a request hits a protected endpoint.**
`HTTPBearer(auto_error=False)` extracts the header; a missing token raises `TOKEN_MISSING`
(401 + `WWW-Authenticate`). `decode_access_token` verifies signature, expiry (`TOKEN_EXPIRED`)
and that `type == "access"` and `sub` is numeric. The user is then **reloaded from the
database** — so deactivation or a role change applies to the next request, not the next login.
See `app/core/dependencies.py`, `app/core/security.py`.

**2. Why reload the user on every request instead of trusting the token?**
A token carries claims, not truth. If it carried the role, demoting an admin wouldn't take
effect until the token expired. The cost is one indexed lookup per request.

**3. How do you prevent privilege escalation during registration?**
`RegisterRequest` has no role field (unknown fields are ignored), and the service never reads
one. Registration always creates `USER`; admins are seeded out-of-band by
`app/cli/seed_admin.py`. Test: `test_register_ignores_role_supplied_by_the_client`.

**4. Why Argon2id rather than bcrypt?**
Memory-hard, no 72-byte truncation, current OWASP recommendation. Also `passlib` — the usual
bcrypt wrapper — is unmaintained and breaks with bcrypt ≥ 4.1; `pwdlib` avoids that.

**5. You store the JWT in `localStorage` — isn't that an XSS risk?**
Yes, and it's documented as a known limitation. Mitigations today: React escapes output and
we never use `dangerouslySetInnerHTML`. A production system should move to an httpOnly,
SameSite cookie with CSRF protection, or a BFF.

**6. Can you revoke a token?**
Not individually. Deactivation works because the user is reloaded per request, but a stolen
unexpired token lives until `exp`. Production fix: a `token_version` claim on the user raised
on logout/password change.

**7. Why does login return the same 401 for unknown email and wrong password?**
To avoid account enumeration. The service also hashes against a dummy digest when the account
doesn't exist, so timing doesn't leak it either.
Tests: `test_login_does_not_reveal_whether_an_account_exists`.

### Events and search

**8. How is the unique event code enforced?**
Three layers: schema normalisation to uppercase, a service pre-check for a clean 409, and a
database unique index as the final authority — which also closes the race between two
administrators creating the same code.
Tests: `test_duplicate_event_code_is_rejected`, `…_is_case_insensitive`.

**9. Rule 1 says updating to another event's code must fail but keeping your own must pass.**
The service compares the found code's `id` with the event being updated:
`if existing is not None and existing.id != event.id: raise EventCodeAlreadyExists`.
Test: `test_update_may_keep_the_events_own_event_code`.

**10. Why can't I edit seat counts in the update form?**
Inventory has exactly one write path (`add-seats`), so `available ≤ total` and "more seats
than sold" can't be violated by a generic update. The schema split is deliberate:
`EventBase` (editable fields) vs `EventCreate` (adds `total_seats`).

**11. Why is `GET /api/events/search` declared before `GET /api/events/{id}`?**
FastAPI matches in declaration order; otherwise "search" is parsed as an event id and the
request 422s. There's a test for it: `test_search_route_is_not_captured_as_an_event_id`.

**12. How do you prevent `%` in the search box from matching everything?**
`_contains()` escapes `\`, `%` and `_` and the query passes `escape="\\"`.
Test: `test_search_treats_sql_wildcards_as_literal_text`.

**13. SQL injection?**
No string-built SQL anywhere. Filters are SQLAlchemy expressions bound as parameters; the
only interpolation is the escaped LIKE pattern.

**14. Why does a past event still exist in the database?**
Rule 3 is about *booking*, not about the catalogue. Admins may backfill or keep history;
public discovery excludes past events unless `include_past=true`.

### Booking and inventory (the core)

**15. Two users book the last seat at the same time. What happens?**
Both transactions try `SELECT … FOR UPDATE` on the event row. The first acquires it, sees
1 seat, decrements to 0, inserts the booking, commits. The second blocks, then reads 0 and
returns 409 `INSUFFICIENT_SEATS`. Test: `test_simultaneous_requests_cannot_oversell_the_last_seat`.

**16. Why pessimistic locking instead of an atomic conditional UPDATE?**
Both are correct. `UPDATE … WHERE available_seats >= :n` is lock-free but returns one
rowcount, so it can't distinguish "no such event" (404) from "already started" (400) from
"sold out" (409) — the error codes the API contract promises. `FOR UPDATE` lets the service
classify precisely, at the cost of serialising writers per event.
The atomic pattern is the right answer if asked "how else would you do it?".

**17. What isolation level do you rely on?**
PostgreSQL's default, READ COMMITTED. `FOR UPDATE` re-reads the latest committed row after
the lock is granted, so the stale seat count can't survive.

**18. Could this deadlock?**
Not with this lock order. Booking locks only the event row. Cancellation locks the booking
row (its conditional update) and then the event row. A booking never waits on an existing
booking row, so no cycle exists.

**19. What if the process dies mid-transaction?**
PostgreSQL rolls back on connection loss. Seat decrement and booking insert are in the same
transaction, so you cannot end up with one without the other.

**20. Why the price snapshot column?**
Joining to `events.ticket_price` at read time would rewrite history whenever an admin edits
the price. `ticket_price_at_booking` freezes it.
Test: `test_price_snapshot_survives_a_later_price_change`.

**21. What stops `total_price` from being wrong?**
A CHECK constraint: `total_price = ticket_price_at_booking * tickets`. The formula is an
invariant, not a convention — no code path can persist inconsistent arithmetic.

**22. Why does the API return money as strings?**
`NUMERIC(10,2)` → `Decimal` → decimal string in JSON. Floats would introduce rounding drift.
The frontend only converts in `formatCurrency`.

**23. Why is `available_seats` on the event instead of counting bookings?**
One hot row is easy to lock and to constrain; counting rows can't express "seats were added"
and gets slower as bookings grow.

**24. Why does the loser of a race get 409 and not 400?**
409 is a conflict with the current state of the resource, which is exactly what a lost
inventory race is. 400 is used for a rule violation the client could have known
(event already started).

### Cancellation and add-seats

**25. How do you prevent double cancellation?**
A conditional update: `UPDATE bookings SET status='CANCELLED', cancelled_at=… WHERE id=:id AND
status='CONFIRMED'`. The loser updates zero rows and gets 409. A check-then-write would race.
Test: `test_a_booking_cannot_be_cancelled_twice`.

**26. How is atomicity proven?**
`test_cancellation_that_fails_midway_changes_nothing` monkeypatches the seat-release step to
raise and asserts, in a fresh query, that the booking is still CONFIRMED and the seat still
sold.

**27. Can an admin cancel someone else's booking?**
No — ownership is not a privilege. Test: `test_admin_cannot_cancel_someone_elses_booking`.

**28. Why is `add-seats` a single UPDATE statement?**
`SET total = total + n, available = available + n` does the arithmetic on the current row
value. A read-modify-write would overwrite a concurrent booking's decrement — that exact lost
update was observed before the fix.

### Testing

**29. Why PostgreSQL for tests and not SQLite?**
Rule 7 depends on `FOR UPDATE`, CHECK constraints and FK restrictions. SQLite doesn't
implement those faithfully, so the concurrency proof would be theatre.

**30. How do you isolate tests?**
Each test starts with `TRUNCATE … RESTART IDENTITY CASCADE` on the dedicated
`seatwise_test` database — chosen over transaction rollback because concurrency tests need
genuinely independent sessions.

**31. How does the concurrency test work?**
`threading.Barrier` releases workers simultaneously; each opens its own session and calls the
service. Assertions: exactly one success, three `INSUFFICIENT_SEATS`, `available_seats == 0`,
exactly one confirmed booking. HTTP is bypassed on purpose because Starlette's TestClient
funnels requests through one portal.

**32. Did you ever write a test that passed for the wrong reason?**
Yes — and it's in the history. Several "unknown event returns 404" tests passed before the
routes existed, and search-validation tests passed because `/search` was parsed as an event
id and returned 422. Both were fixed by adding control assertions (call the happy path first)
before the green step.

**33. What does the data-testid audit do?**
Walks eleven page/dialog states and fails if any button, link, input, select or textarea is
missing `data-testid` — the brief's requirement, enforced rather than assumed.

### Frontend

**34. Why no TanStack Query?**
Not in the mandated stack. A 40-line `useAsync` hook provides the same
loading/error/success contract, and cancellation on unmount prevents stale responses.

**35. How does the UI handle an expired token?**
The Axios interceptor normalises every failure and, on a 401 from an *authenticated* request,
dispatches an event that `AuthContext` listens to → clears the session. A failed login does
not log anyone out, because no token was attached.

**36. Tell me about a frontend bug you found.**
Every handled API error rendered "Something went wrong" — the interceptor normalised failures,
then callers ran them through `toApiError` again, which only recognised `AxiosError`. My first
fix (returning early for anything that "looked normalised") broke it differently, because
`AxiosError` also has `status`/`code`/`message`. Correct fix: parse `AxiosError` first, then
short-circuit already-normalised errors. Found by browser-level interaction tests, not by the
compiler.

**37. How are routes protected?**
`RequireAuth`/`RequireAdmin` redirect with `returnTo`; the API independently enforces the
same rules. The client guard is UX, not security.

**38. How do you know the layout is responsive?**
Playwright captures at 1440/768/375 px and asserts `scrollWidth - clientWidth == 0` on every
screen — a machine-checked "no horizontal scroll".

### Git, process and AI

**39. Show me the TDD evidence.**
Pick any pair, e.g. `9398795` (28 failing auth tests) then `795e466` and `96f1190`
(implementation). Or `f73bdec` (concurrency test, red) then `440f36c` (the lock). The commit
messages record the red-run evidence: "four simultaneous requests for a one-seat event all
succeeded before the lock".

**40. Why is AI listed as co-author?**
The brief requires `Co-authored-by:` on any commit where an AI tool contributed — and it did,
in architecture drafts, implementation and review. All 28 commits carry it, with two blank
lines before the trailer, as specified.

**41. How was AI used, precisely?**
It drafted the architecture and most implementation under my direction; I made the decisions
at each gate, rejected or modified suggestions (MSW, the first error-normalisation fix,
requiring `total_seats` on update, a one-commit frontend), and ran every verification command
that produced the numbers in the README. The honest summary is in the README's **My AI Usage**.

**42. What can't you explain yet?** ← answer this one truthfully; it's a normal answer.
Name it, then say what you're doing about it (`docs/OWNERSHIP-PLAN.md`).

## 5. The four answers people fumble

1. **"Why not just a CHECK constraint?"** The CHECK prevents corruption but surfaces as a 500;
   the lock produces the correct 409. Constraints are the last line of defence, not the
   mechanism.
2. **"Why 409 vs 400?"** 409 = the request conflicts with current state (sold out, duplicate
   code, already cancelled). 400 = the request violates a rule the client could have known
   (event already started).
3. **"How would you revoke a token?"** `token_version` claim + column, incremented on logout
   or password change, compared on each request. Don't say "delete the token" — the server
   never stored it.
4. **"What happens if two cancels race?"** The conditional UPDATE: one rowcount 1, one 0 →
   409. Seats restored exactly once.

## 6. If they ask "what would you change at 100× scale?"

- **Contention:** a single event row is the bottleneck. Split inventory into seat blocks with
  `FOR UPDATE SKIP LOCKED` (or a reservation table), so unrelated bookings don't queue.
- **Reads:** `pg_trgm` GIN index for `ILIKE '%…%'`, plus a materialised availability view.
- **Auth:** short-lived access tokens + refresh rotation, plus `token_version` revocation.
- **Operations:** structured logs with request IDs, metrics on booking latency and lock waits,
  rate limiting on `/auth/*` and `/book`, and a queue for confirmation emails.
- **Correctness:** property-based tests over the booking invariants; chaos test that kills the
  API mid-transaction to prove rollback end to end.
