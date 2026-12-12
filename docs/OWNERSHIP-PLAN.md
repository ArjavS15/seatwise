# Ownership plan — make the code yours before the interview

The submission is honest: AI-assisted, developer-led. The gap to close is **capability** —
being able to walk into the interview and defend every important line. This plan closes it in
about two focused days. Each drill has a command, a definition of done, and a way to prove it
to yourself without looking at the solution.

> **Honesty rule:** do not claim a drill you skipped — not in the README, not in the interview.
> The goal is that you can *do* these things, not that you wrote down that you did.

---

## Day 1, morning — run everything yourself (60–90 min)

You have never personally run this project. Start there.

```bash
# 1. Full stack
docker compose up -d
# open http://localhost:8080, log in as admin@seatwise.dev / Admin123! (from .env)

# 2. Backend gates
cd backend
.venv\Scripts\Activate.ps1          # or: source .venv/bin/activate
pytest -q
ruff check .
alembic check

# 3. Frontend gates
cd ../frontend
npm test
npm run build
npm run test:e2e

# 4. Read the history you are submitting
cd ..
git log --oneline
```

**Done when:** you can state the test counts (153 / 78 / 6) without looking, and you have
personally seen the red→green pairs in `git log`.

---

## Day 1, afternoon — Drill 1: read and restate (90 min)

Read these five files in this order. After each, close it and answer the questions out loud.
If you can't, read it again — do not move on.

| # | File | Answer without looking |
| --- | --- | --- |
| 1 | `backend/app/services/booking_service.py` | What are the four checks before any write? What is committed together? Why is `booking_datetime` passed in rather than taken from the database? |
| 2 | `backend/app/repositories/event_repository.py` | What does `get_for_update` add over `get_by_id`? Why is `add_seats` written as `column + n`? |
| 3 | `backend/app/models/booking.py` | Name every CHECK constraint and the bug each one prevents. Why is `ticket_price_at_booking` a column? |
| 4 | `backend/app/core/error_handlers.py` + `errors.py` | Why does every failure share one JSON envelope? What distinguishes 401 from 403 here? |
| 5 | `frontend/src/context/AuthContext.tsx` | Why does it call `/auth/me` instead of trusting the stored user? What happens on a 401 from an authenticated request? |

**Done when:** a friend can read the file and ask "why?" and you answer without opening it.

---

## Day 2, morning — Drill 2: rebuild the booking lock (2 h)

This is the heart of the kata. You will write it yourself.

1. Save the current version somewhere outside the repo (`booking_service.py.original`).
2. Replace the body of `BookingService.book` with `raise NotImplementedError`.
3. Run `pytest tests/test_bookings.py tests/test_concurrency.py -q` and read the failures.
   **This is the red step — you should see every booking test fail.**
4. Write your own implementation. Use the docstring, the tests, and the database model as your
   specification. You may consult the original only when stuck, and then close it and type it
   from memory.
5. Run the full backend suite until green.
6. Restore nothing — commit your version with a message in your own words, e.g.
   `feat: rebuild booking transaction from the tests`.

**Done when:** `pytest tests/test_concurrency.py -v` passes three times in a row and you can
explain why the second thread sees 0 seats.

Repeat the same procedure for:
- `BookingService.cancel` (conditional update — why `WHERE status='CONFIRMED'`?)
- `BookingRepository.list_for_user` (why `joinedload`? why `id desc` as tie-breaker?)
- `EventRepository.search` (build the filter list yourself; then explain the LIKE escaping)

---

## Day 2, afternoon — Drill 3: write ten tests yourself (2 h)

Write **new** tests, not copies, one per bullet. Each must fail before you make a change if it
is testing new behaviour — otherwise say in your own words why it already passes.

1. Booking exactly one seat below capacity, then one more → 409 and inventory unchanged.
2. Two bookings from the same user on the same event → both exist (the rules allow it).
3. Cancelling one of two bookings restores only that booking's tickets.
4. `tickets` sent as a float string (`"2"`) → 422, not a silent conversion.
5. A search with `include_past=true` and a past-only name filter returns the old event.
6. `PAGE_SIZE` boundary: page 2 with exactly one page of data → empty items, correct total.
7. An admin renames an event while keeping its code → 200 (Rule 1 nuance).
8. A second admin adds seats during a booking → final inventory equals the arithmetic
   (book 2, add 5, total 105 → 103 available).
9. Cancelled booking then re-book the same seats → succeeds.
10. An expired token on `/api/bookings/me` → 401 `TOKEN_EXPIRED` (build the token with
    `exp` in the past, as `tests/test_auth.py` does).

**Done when:** the ten tests are in the suite, pass, and you can explain what each would catch
in production. Put them in the existing files so they read naturally.

---

## Day 3 — Drill 4: mock interview (90 min)

Use `docs/INTERVIEW-GUIDE.md` section 4. Rules:

- Answer out loud, no notes, no opening the files.
- For each answer, say the file or test name you would point at.
- Score yourself: 1 point if the answer is correct and complete, 0 otherwise.

**Pass bar:** 35 of 42 without notes. Below 25: redo Drill 1. Between 25 and 35: re-read the
sections you missed and repeat the next day.

Then rehearse the **live demo** (section 2) once with a timer. Target 8–10 minutes.

---

## Optional but strongest — Drill 5: own a change (1–2 h)

Pick one small feature and implement it yourself end to end, tests first:

- `GET /api/events/{id}/availability` returning seats plus a sold-out flag, or
- an `include_cancelled` filter on `/api/bookings/me`, or
- a "sold out" chip on the event card in the frontend.

Write the failing test, implement, commit. This is the only drill that adds evidence to the
repository that is unambiguously yours — and it is a natural answer to "what would you add
next?".

---

## Ready checklist

- [ ] I ran the full stack and every test suite myself.
- [ ] I can explain the booking transaction, including the lock, without notes.
- [ ] I can explain why cancellation uses a conditional update.
- [ ] I can name every database constraint and the bug it prevents.
- [ ] I rebuilt at least the booking path in my own words (Drill 2).
- [ ] I wrote at least ten tests myself (Drill 3).
- [ ] I answered 35+ interview questions out loud without notes.
- [ ] I rehearsed the demo in under ten minutes.
- [ ] The README's **My AI Usage** describes exactly this work — no more, no less.
