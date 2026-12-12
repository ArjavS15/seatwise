import { expect, test } from "@playwright/test";

const ADMIN = { email: "admin@seatwise.dev", password: "Admin123!" };
const RUN = `E2E-${Date.now()}`;

async function loginAsAdmin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.fill('[data-testid="login-email-input"]', ADMIN.email);
  await page.fill('[data-testid="login-password-input"]', ADMIN.password);
  await page.click('[data-testid="login-submit"]');
  await expect(page).toHaveURL(/\/events/);
}

test("an administrator can manage an event end to end", async ({ page }) => {
  const code = `${RUN}-MGT`;

  await loginAsAdmin(page);

  // Dashboard metrics come from the API.
  await page.goto("/admin");
  await expect(page.getByTestId("stat-total-events")).toBeVisible();
  await expect(page.getByTestId("dashboard-upcoming-list")).toBeVisible();

  // Create.
  await page.goto("/admin/events");
  await page.click('[data-testid="create-event-button"]');
  await expect(page.getByTestId("event-form-dialog")).toBeVisible();
  await page.fill('[data-testid="event-form-code"]', code);
  await page.fill('[data-testid="event-form-name"]', `Managed Event ${RUN}`);
  await page.fill('[data-testid="event-form-venue"]', "Admin Hall");
  await page.fill('[data-testid="event-form-price"]', "40.00");
  await page.fill('[data-testid="event-form-seats"]', "20");
  await page.fill('[data-testid="event-form-description"]', "Created by the admin end-to-end test.");
  await page.click('[data-testid="event-form-submit"]');
  await expect(page.getByTestId(`admin-event-row-${code}`)).toBeVisible();

  // Add seats: 20 -> 25.
  await page.click(`[data-testid="admin-add-seats-${code}"]`);
  await expect(page.getByTestId("add-seats-dialog")).toBeVisible();
  await page.fill('[data-testid="add-seats-input"]', "5");
  await page.click('[data-testid="add-seats-submit"]');
  await expect(page.getByTestId(`admin-event-row-${code}`)).toContainText("25/25");

  // Edit.
  await page.click(`[data-testid="admin-edit-${code}"]`);
  await page.fill('[data-testid="event-form-name"]', `Renamed Event ${RUN}`);
  await page.click('[data-testid="event-form-submit"]');
  await expect(page.getByTestId(`admin-event-row-${code}`)).toContainText(`Renamed Event ${RUN}`);

  // Delete (no bookings yet, so the server allows it).
  await page.click(`[data-testid="admin-delete-${code}"]`);
  await expect(page.getByTestId("delete-event-dialog")).toBeVisible();
  await page.click('[data-testid="delete-event-confirm"]');
  await expect(page.getByTestId(`admin-event-row-${code}`)).toBeHidden();
});

test("a duplicate event code is reported on the code field", async ({ page }) => {
  const code = `${RUN}-DUP`;

  await loginAsAdmin(page);
  await page.goto("/admin/events");

  await page.click('[data-testid="create-event-button"]');
  await page.fill('[data-testid="event-form-code"]', code);
  await page.fill('[data-testid="event-form-name"]', `First ${RUN}`);
  await page.fill('[data-testid="event-form-venue"]', "Admin Hall");
  await page.fill('[data-testid="event-form-price"]', "10.00");
  await page.fill('[data-testid="event-form-description"]', "First event for the duplicate test.");
  await page.click('[data-testid="event-form-submit"]');
  await expect(page.getByTestId(`admin-event-row-${code}`)).toBeVisible();

  await page.click('[data-testid="create-event-button"]');
  await page.fill('[data-testid="event-form-code"]', code);
  await page.fill('[data-testid="event-form-name"]', `Second ${RUN}`);
  await page.fill('[data-testid="event-form-venue"]', "Admin Hall");
  await page.fill('[data-testid="event-form-price"]', "10.00");
  await page.fill('[data-testid="event-form-description"]', "Second event for the duplicate test.");
  await page.click('[data-testid="event-form-submit"]');

  await expect(page.getByTestId("event-form-dialog")).toContainText(
    "An event with this code already exists.",
  );
  await page.click('[data-testid="event-form-cancel"]');
});
