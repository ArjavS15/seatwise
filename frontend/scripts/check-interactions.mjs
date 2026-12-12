/** Browser interaction check for the admin dialogs and the cancellation flow. */
import { chromium } from "@playwright/test";

const BASE = "http://localhost:5173";
const ADMIN = { email: "admin@seatwise.dev", password: "Admin123!" };
const DEMO = { email: "demo@seatwise.dev", password: "Secret123!" };

const results = [];
function check(name, passed, detail = "") {
  results.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function login(page, { email, password }) {
  await page.goto(`${BASE}/login`);
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit"]');
  await page.waitForURL(/\/events/, { timeout: 20000 });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  await login(page, ADMIN);
  await page.goto(`${BASE}/admin/events`);
  await page.waitForSelector('[data-testid="manage-events-table"]');

  // ---------------------------------------------------------------- create
  await page.click('[data-testid="create-event-button"]');
  await page.waitForSelector('[data-testid="event-form-dialog"]');
  await page.fill('[data-testid="event-form-code"]', "UI-TEST-001");
  await page.fill('[data-testid="event-form-name"]', "UI Test Event");
  await page.fill('[data-testid="event-form-venue"]', "Test Hall");
  await page.fill('[data-testid="event-form-price"]', "19.99");
  await page.fill('[data-testid="event-form-description"]', "Created through the admin dialog.");
  await page.click('[data-testid="event-form-submit"]');
  const created = await page
    .waitForSelector('[data-testid="admin-event-row-UI-TEST-001"]', { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  check("admin can create an event through the dialog", created);

  // ------------------------------------------------------- duplicate code
  await page.click('[data-testid="create-event-button"]');
  await page.fill('[data-testid="event-form-code"]', "UI-TEST-001");
  await page.fill('[data-testid="event-form-name"]', "Duplicate Code Event");
  await page.fill('[data-testid="event-form-venue"]', "Test Hall");
  await page.fill('[data-testid="event-form-price"]', "10.00");
  await page.fill('[data-testid="event-form-description"]', "Should be rejected as duplicate.");
  await page.click('[data-testid="event-form-submit"]');
  const duplicateError = await page
    .waitForFunction(
      () =>
        document.body.innerText.includes("An event with this code already exists."),
      { timeout: 15000 },
    )
    .then(() => true)
    .catch(() => false);
  check("duplicate event code is reported on the field", duplicateError);
  await page.click('[data-testid="event-form-cancel"]');

  // -------------------------------------------------------------- add seats
  const row = page.locator('[data-testid="admin-event-row-UI-TEST-001"]');
  const seatsBefore = (await row.innerText()).match(/(\d+)\/(\d+)/)?.[2];
  await page.click('[data-testid="admin-add-seats-UI-TEST-001"]');
  await page.waitForSelector('[data-testid="add-seats-dialog"]');
  await page.fill('[data-testid="add-seats-input"]', "5");
  await page.click('[data-testid="add-seats-submit"]');
  await page.waitForFunction(
    (before) => {
      const cell = document.querySelector('[data-testid="admin-event-row-UI-TEST-001"]');
      const match = cell?.textContent?.match(/(\d+)\/(\d+)/);
      return match ? Number(match[2]) === Number(before) + 5 : false;
    },
    seatsBefore,
    { timeout: 15000 },
  ).catch(() => null);
  const seatsAfter = (await row.innerText()).match(/(\d+)\/(\d+)/)?.[2];
  check("admin can add seats", Number(seatsAfter) === Number(seatsBefore) + 5, `${seatsBefore} -> ${seatsAfter}`);

  // ------------------------------------------------------------------ edit
  await page.click('[data-testid="admin-edit-UI-TEST-001"]');
  await page.waitForSelector('[data-testid="event-form-dialog"]');
  await page.fill('[data-testid="event-form-name"]', "UI Test Event Renamed");
  await page.click('[data-testid="event-form-submit"]');
  const renamed = await page
    .waitForFunction(
      () => document.body.innerText.includes("UI Test Event Renamed"),
      { timeout: 15000 },
    )
    .then(() => true)
    .catch(() => false);
  check("admin can edit an event", renamed);

  // ---------------------------------------------------------------- delete
  await page.click('[data-testid="admin-delete-UI-TEST-001"]');
  await page.waitForSelector('[data-testid="delete-event-dialog"]');
  await page.click('[data-testid="delete-event-confirm"]');
  const deleted = await page
    .waitForSelector('[data-testid="admin-event-row-UI-TEST-001"]', {
      state: "detached",
      timeout: 15000,
    })
    .then(() => true)
    .catch(() => false);
  check("admin can delete an event with no bookings", deleted);

  // ------------------------------------------------- cancel a booking (user)
  await page.click('[data-testid="auth-logout-button"]');
  await login(page, DEMO);

  // Book a seat first so the cancellation path always has a confirmed booking to act on.
  await page.goto(`${BASE}/events`);
  await page.waitForSelector('[data-testid="event-details-link-SW-2026-006"]');
  await page.click('[data-testid="event-details-link-SW-2026-006"]');
  await page.waitForSelector('[data-testid="book-confirm-button"]');
  await page.click('[data-testid="book-confirm-button"]');
  await page.waitForSelector('[data-testid="booking-confirmation"]');
  check("user can book seats through the event page", true);

  await page.goto(`${BASE}/bookings`);
  await page.waitForSelector('[data-testid="bookings-list"]');
  const confirmButton = page.locator('[data-testid^="cancel-booking-button-"]').first();
  const hasBooking = (await confirmButton.count()) > 0;
  if (hasBooking) {
    await confirmButton.click();
    await page.waitForSelector('[data-testid="cancel-booking-dialog"]');
    await page.click('[data-testid="cancel-dialog-confirm"]');
    const cancelled = await page
      .waitForSelector('[data-testid="booking-status-cancelled"]', { timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    check("user can cancel a booking through the confirmation dialog", cancelled);
  } else {
    check("user can cancel a booking through the confirmation dialog", false, "no cancellable booking");
  }

  // ---------------------------------------------------------- error presentation
  const errorContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errorPage = await errorContext.newPage();
  errorPage.setDefaultTimeout(20000);

  await errorPage.goto(`${BASE}/events/999999`);
  const notFoundText = await errorPage
    .waitForSelector('[data-testid="error-state"]', { timeout: 15000 })
    .then(() => errorPage.locator('[data-testid="error-state"]').innerText())
    .catch(() => "");
  check(
    "missing event shows the server's NOT_FOUND message",
    notFoundText.includes("Event not found.") && notFoundText.includes("NOT_FOUND"),
    notFoundText.replace(/\s+/g, " ").slice(0, 80),
  );

  await errorPage.goto(`${BASE}/login`);
  await errorPage.fill('[data-testid="login-email-input"]', "demo@seatwise.dev");
  await errorPage.fill('[data-testid="login-password-input"]', "WrongPassword123!");
  await errorPage.click('[data-testid="login-submit"]');
  const loginError = await errorPage
    .waitForSelector('[data-testid="login-error"]', { timeout: 15000 })
    .then(() => errorPage.locator('[data-testid="login-error"]').innerText())
    .catch(() => "");
  check(
    "invalid credentials show the correct message",
    loginError.includes("Email or password is incorrect"),
    loginError.slice(0, 80),
  );

  await errorContext.close();
  await browser.close();

  const failed = results.filter((result) => !result.passed);
  console.log(`\n${results.length - failed.length}/${results.length} interaction checks passed`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
