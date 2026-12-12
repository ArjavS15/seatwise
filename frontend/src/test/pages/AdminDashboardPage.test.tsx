import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AdminDashboardPage from "@/pages/AdminDashboardPage";
import * as eventService from "@/services/eventService";
import { makeEvent, pageOf, renderWithProviders } from "@/test/helpers";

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

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    vi.mocked(eventService.getAdminStats).mockResolvedValue({
      total_events: 7,
      upcoming_events: 6,
      total_bookings: 3,
      seats_available: 5568,
    });
    vi.mocked(eventService.listEvents).mockResolvedValue(pageOf([makeEvent()]));
  });

  it("shows every dashboard metric from the API", async () => {
    renderWithProviders(<AdminDashboardPage />, { route: "/admin" });

    expect(await screen.findByTestId("stat-total-events")).toHaveTextContent("7");
    expect(screen.getByTestId("stat-upcoming-events")).toHaveTextContent("6");
    expect(screen.getByTestId("stat-total-bookings")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-seats-available")).toHaveTextContent("5568");
  });

  it("lists the next events on sale", async () => {
    renderWithProviders(<AdminDashboardPage />, { route: "/admin" });

    const list = await screen.findByTestId("dashboard-upcoming-list");
    expect(list).toHaveTextContent("SW-TEST-001");
    expect(list).toHaveTextContent("Aurora Live");
  });

  it("offers the administrator actions", async () => {
    renderWithProviders(<AdminDashboardPage />, { route: "/admin" });

    expect(await screen.findByTestId("dashboard-create-event-link")).toHaveAttribute(
      "href",
      "/admin/events?create=1",
    );
    expect(screen.getByTestId("dashboard-manage-events-link")).toHaveAttribute(
      "href",
      "/admin/events",
    );
  });
});
