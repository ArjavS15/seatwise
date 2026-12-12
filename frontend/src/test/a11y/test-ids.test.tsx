import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "@/App";
import * as authService from "@/services/authService";
import * as bookingService from "@/services/bookingService";
import * as eventService from "@/services/eventService";
import {
  apiError,
  makeBooking,
  makeEvent,
  makeUser,
  pageOf,
  renderWithProviders,
  signIn,
} from "@/test/helpers";

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

vi.mock("@/services/bookingService", () => ({
  bookTickets: vi.fn(),
  myBookings: vi.fn(),
  cancelBooking: vi.fn(),
}));

vi.mock("@/services/eventService", () => ({
  searchEvents: vi.fn(),
  listEvents: vi.fn(),
  getEvent: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  addSeats: vi.fn(),
  getAdminStats: vi.fn(),
}));

/** The brief requires a data-testid on every interactive element. */
function assertEveryInteractiveElementIsTagged(label: string) {
  const interactive = document.querySelectorAll("button, a[href], input, select, textarea");
  expect(interactive.length, `${label}: no interactive elements found`).toBeGreaterThan(0);

  const missing = Array.from(interactive)
    .filter((element) => !element.hasAttribute("data-testid"))
    .map((element) => element.outerHTML.slice(0, 120));

  expect(missing, `${label}: interactive elements without data-testid`).toEqual([]);
}

async function settle() {
  await waitFor(() => expect(document.querySelector("main")).not.toBeNull());
  // Allow the async loaders behind the route to resolve.
  await new Promise((resolve) => setTimeout(resolve, 120));
}

describe("every interactive element carries a data-testid", () => {
  beforeEach(() => {
    vi.mocked(authService.me).mockRejectedValue(apiError(401, "TOKEN_MISSING", "no session"));
    vi.mocked(eventService.searchEvents).mockResolvedValue(
      pageOf([
        makeEvent({ id: 1, event_code: "SW-001" }),
        makeEvent({ id: 2, event_code: "SW-002", name: "Midnight Jazz" }),
      ]),
    );
    vi.mocked(eventService.getEvent).mockResolvedValue(makeEvent());
    vi.mocked(eventService.listEvents).mockResolvedValue(pageOf([makeEvent()]));
    vi.mocked(eventService.getAdminStats).mockResolvedValue({
      total_events: 1,
      upcoming_events: 1,
      total_bookings: 1,
      seats_available: 10,
    });
    vi.mocked(bookingService.myBookings).mockResolvedValue(
      pageOf([makeBooking({ booking_reference: "SW-ABC12345" })]),
    );
  });

  it.each([
    ["landing", "/"],
    ["events", "/events"],
    ["event details", "/events/1"],
    ["login", "/login"],
    ["register", "/register"],
    ["not found", "/missing-page"],
    ["forbidden", "/forbidden"],
  ])("on the %s page", async (label, route) => {
    renderWithProviders(<App />, { route });
    await settle();

    assertEveryInteractiveElementIsTagged(label);
  });

  it("on the my bookings page", async () => {
    signIn(makeUser());
    renderWithProviders(<App />, { route: "/bookings" });
    await settle();

    assertEveryInteractiveElementIsTagged("my bookings");
  });

  it("in the cancellation dialog", async () => {
    signIn(makeUser());
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: "/bookings" });
    await screen.findByTestId("bookings-list");

    await user.click(screen.getByTestId("cancel-booking-button-SW-ABC12345"));
    await screen.findByTestId("cancel-booking-dialog");

    assertEveryInteractiveElementIsTagged("cancel dialog");
  });

  it("on the admin dashboard", async () => {
    signIn(makeUser({ role: "ADMIN", email: "admin@example.com" }));
    renderWithProviders(<App />, { route: "/admin" });
    await settle();

    assertEveryInteractiveElementIsTagged("admin dashboard");
  });

  it("on the manage events page and its create dialog", async () => {
    signIn(makeUser({ role: "ADMIN", email: "admin@example.com" }));
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: "/admin/events" });
    await screen.findByTestId("manage-events-table");

    assertEveryInteractiveElementIsTagged("manage events");

    await user.click(screen.getByTestId("create-event-button"));
    await screen.findByTestId("event-form-dialog");

    assertEveryInteractiveElementIsTagged("event form dialog");
  });
});
