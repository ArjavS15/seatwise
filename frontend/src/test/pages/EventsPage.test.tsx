import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import EventsPage from "@/pages/EventsPage";
import * as eventService from "@/services/eventService";
import { apiError, makeEvent, pageOf, renderWithProviders } from "@/test/helpers";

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

describe("EventsPage", () => {
  beforeEach(() => {
    vi.mocked(eventService.searchEvents).mockResolvedValue(
      pageOf([
        makeEvent({ id: 1, event_code: "SW-001", name: "Aurora Live" }),
        makeEvent({ id: 2, event_code: "SW-002", name: "Midnight Jazz", venue: "Blue Hall" }),
      ]),
    );
  });

  it("shows a loading state before the results arrive", async () => {
    renderWithProviders(<EventsPage />);

    expect(screen.getByTestId("loading-state")).toBeInTheDocument();
    expect(await screen.findByText("Aurora Live")).toBeInTheDocument();
  });

  it("renders a card per event with venue, price and availability", async () => {
    renderWithProviders(<EventsPage />);

    expect(await screen.findByText("Aurora Live")).toBeInTheDocument();
    expect(screen.getByText("Midnight Jazz")).toBeInTheDocument();
    expect(screen.getAllByText("Phoenix Arena").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$25.50").length).toBeGreaterThan(0);
  });

  it("shows an empty state when nothing matches", async () => {
    vi.mocked(eventService.searchEvents).mockResolvedValue(pageOf([]));
    renderWithProviders(<EventsPage />);

    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
  });

  it("shows an error state and retries the request", async () => {
    vi.mocked(eventService.searchEvents).mockRejectedValue(
      apiError(0, "NETWORK_ERROR", "The Seatwise API could not be reached."),
    );
    renderWithProviders(<EventsPage />);

    expect(await screen.findByTestId("error-state")).toHaveTextContent(
      "The Seatwise API could not be reached.",
    );
    const callsBefore = vi.mocked(eventService.searchEvents).mock.calls.length;

    await userEvent.setup().click(screen.getByTestId("error-retry"));

    await waitFor(() =>
      expect(vi.mocked(eventService.searchEvents).mock.calls.length).toBeGreaterThan(callsBefore),
    );
  });

  it("sends the search term to the API after the debounce", async () => {
    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);
    await screen.findByText("Aurora Live");

    await user.type(screen.getByTestId("events-search-input"), "jazz");

    await waitFor(() => {
      const calls = vi.mocked(eventService.searchEvents).mock.calls;
      const lastQuery = calls[calls.length - 1]?.[0];
      expect(lastQuery?.name).toBe("jazz");
    });
  });

  it("sends the selected category to the API", async () => {
    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);
    await screen.findByText("Aurora Live");

    await user.selectOptions(screen.getByTestId("filters-category-select"), "sports");

    await waitFor(() => {
      const calls = vi.mocked(eventService.searchEvents).mock.calls;
      const lastQuery = calls[calls.length - 1]?.[0];
      expect(lastQuery?.category).toBe("sports");
    });
  });

  it("clears every filter", async () => {
    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);
    await screen.findByText("Aurora Live");

    await user.type(screen.getByTestId("filters-venue-input"), "Phoenix");
    await waitFor(() =>
      expect(vi.mocked(eventService.searchEvents).mock.calls.length).toBeGreaterThan(1),
    );

    await user.click(screen.getByTestId("filters-clear-button"));

    await waitFor(() => {
      const calls = vi.mocked(eventService.searchEvents).mock.calls;
      const lastQuery = calls[calls.length - 1]?.[0];
      expect(lastQuery?.venue).toBeUndefined();
    });
  });
});
