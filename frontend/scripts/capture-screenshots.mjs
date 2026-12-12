/**
 * Captures the screenshots used in the README and checks for horizontal overflow.
 * Run from the frontend directory with the dev server on :5173 and the API on :8010.
 */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = "http://localhost:5173";
const OUT = path.resolve("..", "docs", "screenshots");
const ADMIN = { email: "admin@seatwise.dev", password: "Admin123!" };
const DEMO = { email: "demo@seatwise.dev", password: "Secret123!" };

const overflow = [];

async function shot(page, name, label, fullPage = true) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
  const delta = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  overflow.push({ name, label, delta });
  console.log(`captured ${name} (overflow ${delta}px)`);
}

async function login(page, { email, password }) {
  await page.goto(`${BASE}/login`);
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit"]');
  await page.waitForURL(/\/events/, { timeout: 20000 });
}

async function logout(page) {
  await page.click('[data-testid="auth-logout-button"]');
  await page.waitForSelector('[data-testid="auth-login-link"]');
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- desktop 1440
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await desktop.newPage();
  page.setDefaultTimeout(20000);

  await page.goto(BASE + "/");
  await page.waitForSelector('[data-testid="hero-browse-link"]');
  await shot(page, "landing-desktop-1440", "landing");

  await page.goto(BASE + "/events");
  await page.waitForSelector('[data-testid="event-card-SW-2026-001"]');
  await shot(page, "events-desktop-1440", "events");

  await page.fill('[data-testid="events-search-input"]', "jazz");
  await page.waitForSelector('[data-testid="event-card-SW-2026-005"]');
  await page.waitForTimeout(700);
  await shot(page, "events-filtered-1440", "events filtered");

  await page.fill('[data-testid="events-search-input"]', "");
  await page.click('[data-testid="event-details-link-SW-2026-005"]');
  await page.waitForSelector('[data-testid="event-detail-name"]');
  await shot(page, "event-details-1440", "event details");

  await login(page, DEMO);
  await page.goto(BASE + "/events");
  await page.click('[data-testid="event-details-link-SW-2026-005"]');
  await page.waitForSelector('[data-testid="book-confirm-button"]');
  await page.click('[data-testid="quantity-increase"]');
  await page.click('[data-testid="book-confirm-button"]');
  await page.waitForSelector('[data-testid="booking-confirmation"]');
  await shot(page, "booking-confirmation-1440", "booking confirmation");

  await page.goto(BASE + "/bookings");
  await page.waitForSelector('[data-testid="bookings-list"]');
  await shot(page, "my-bookings-1440", "my bookings");

  await logout(page);
  await login(page, ADMIN);
  await page.goto(BASE + "/admin");
  await page.waitForSelector('[data-testid="stat-total-events"]');
  await page.waitForSelector('[data-testid="dashboard-upcoming-list"]');
  await shot(page, "admin-dashboard-1440", "admin dashboard");

  await page.goto(BASE + "/admin/events");
  await page.waitForSelector('[data-testid="manage-events-table"]');
  await shot(page, "manage-events-1440", "manage events");

  await page.goto(BASE + "/");
  await page.click('[data-testid="theme-toggle"]');
  await page.waitForTimeout(300);
  await shot(page, "landing-dark-1440", "landing dark");

  await desktop.close();

  // ---------------------------------------------------------------- tablet 768
  const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const tabletPage = await tablet.newPage();
  await tabletPage.goto(BASE + "/events");
  await tabletPage.waitForSelector('[data-testid="event-card-SW-2026-001"]');
  await shot(tabletPage, "events-tablet-768", "events tablet");
  await tablet.close();

  // ---------------------------------------------------------------- mobile 375
  const mobile = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobile.newPage();

  await mobilePage.goto(BASE + "/");
  await mobilePage.waitForSelector('[data-testid="hero-browse-link"]');
  await shot(mobilePage, "landing-mobile-375", "landing mobile");

  await mobilePage.goto(BASE + "/events");
  await mobilePage.waitForSelector('[data-testid="event-card-SW-2026-001"]');
  await shot(mobilePage, "events-mobile-375", "events mobile");

  await mobilePage.click('[data-testid="event-details-link-SW-2026-005"]');
  await mobilePage.waitForSelector('[data-testid="event-detail-name"]');
  await shot(mobilePage, "event-details-mobile-375", "event details mobile");

  await mobilePage.goto(BASE + "/login");
  await mobilePage.waitForSelector('[data-testid="login-form"]');
  await shot(mobilePage, "login-mobile-375", "login mobile");

  await mobile.close();
  await browser.close();

  const failures = overflow.filter((entry) => entry.delta > 1);
  if (failures.length > 0) {
    console.error("horizontal overflow detected:", JSON.stringify(failures, null, 2));
    process.exitCode = 1;
  } else {
    console.log("no horizontal overflow at any captured viewport");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
