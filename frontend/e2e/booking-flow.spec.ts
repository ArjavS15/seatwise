import { expect, test, type APIRequestContext } from "@playwright/test";

const API = "http://127.0.0.1:8010/api";
const ADMIN = { email: "admin@seatwise.dev", password: "Admin123!" };
const RUN = `E2E-${Date.now()}`;

async function adminToken(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${API}/auth/login`, { data: ADMIN });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).access_token;
}

async function createEvent(request: APIRequestContext, token: string, name: string) {
  const response = await request.post(`${API}/events`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      event_code: `${RUN}-${name.slice(0, 3).toUpperCase()}`,
      name,
      description: "Created by the end-to-end suite.",
      venue: "E2E Hall",
      category: "concert",
      event_datetime: "2030-06-01T18:00:00+00:00",
      ticket_price: "12.34",
      total_seats: 5,
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}

test("a new user can register, book two tickets and cancel the booking", async ({ page, request }) => {
  const token = await adminToken(request);
  const event = await createEvent(request, token, `Booking Flow ${RUN}`);

  // Registration through the interface.
  await page.goto("/register");
  await page.fill('[data-testid="register-name-input"]', "End To End");
  await page.fill('[data-testid="register-email-input"]', `e2e.${RUN.toLowerCase()}@example.com`);
  await page.fill('[data-testid="register-password-input"]', "Secret123!");
  await page.fill('[data-testid="register-confirm-input"]', "Secret123!");
  await page.click('[data-testid="register-submit"]');
  await expect(page).toHaveURL(/\/events/);

  // Discovery and booking.
  await page.fill('[data-testid="events-search-input"]', event.name);
  await expect(page.getByTestId(`event-card-${event.event_code}`)).toBeVisible();
  await page.click(`[data-testid="event-details-link-${event.event_code}"]`);
  await expect(page.getByTestId("event-detail-name")).toHaveText(event.name);

  await page.click('[data-testid="quantity-increase"]');
  await expect(page.getByTestId("booking-total")).toHaveText("$24.68");
  await page.click('[data-testid="book-confirm-button"]');

  const confirmation = page.getByTestId("booking-confirmation");
  await expect(confirmation).toBeVisible();
  const reference = (await page.getByTestId("booking-confirmation-reference").innerText()).trim();
  expect(reference).toMatch(/^SW-[0-9A-HJKMNP-TV-Z]{8}$/);

  // The server decremented inventory by the booked quantity.
  const afterBooking = await request.get(`${API}/events/${event.id}`);
  expect((await afterBooking.json()).available_seats).toBe(3);

  // My bookings shows it, and cancellation restores the seats.
  await page.click('[data-testid="confirmation-my-bookings-link"]');
  await expect(page.getByTestId(`booking-card-${reference}`)).toBeVisible();
  await page.click(`[data-testid="cancel-booking-button-${reference}"]`);
  await expect(page.getByTestId("cancel-booking-dialog")).toBeVisible();
  await page.click('[data-testid="cancel-dialog-confirm"]');
  await expect(page.getByTestId("booking-status-cancelled")).toBeVisible();

  const afterCancel = await request.get(`${API}/events/${event.id}`);
  expect((await afterCancel.json()).available_seats).toBe(5);
});

test("a booking beyond the remaining seats is refused by the server", async ({ page, request }) => {
  const token = await adminToken(request);
  const event = await createEvent(request, token, `Limited ${RUN}`);

  const soldOut = await request.post(`${API}/events/${event.id}/book`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { tickets: 5 },
  });
  expect(soldOut.ok()).toBeTruthy();

  await page.goto("/login");
  await page.fill('[data-testid="login-email-input"]', "demo@seatwise.dev");
  await page.fill('[data-testid="login-password-input"]', "Secret123!");
  await page.click('[data-testid="login-submit"]');
  await expect(page).toHaveURL(/\/events/);

  await page.goto(`/events/${event.id}`);
  await expect(page.getByTestId("event-status-sold-out")).toBeVisible();
  await expect(page.getByTestId("quantity-input")).toBeDisabled();
});

test("anonymous visitors are redirected to sign in with their destination preserved", async ({ page }) => {
  await page.goto("/bookings");

  await expect(page).toHaveURL(/\/login\?returnTo=%2Fbookings/);
  await expect(page.getByTestId("login-form")).toBeVisible();
});

test("a normal user cannot reach the administrator area", async ({ page }) => {
  await page.goto("/login");
  await page.fill('[data-testid="login-email-input"]', "demo@seatwise.dev");
  await page.fill('[data-testid="login-password-input"]', "Secret123!");
  await page.click('[data-testid="login-submit"]');
  await expect(page).toHaveURL(/\/events/);

  await page.goto("/admin");

  await expect(page).toHaveURL(/\/forbidden/);
  await expect(page.getByText("Administrator access required")).toBeVisible();
});
