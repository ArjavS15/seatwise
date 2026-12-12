import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import EventDetailsPage from "@/pages/EventDetailsPage";
import * as bookingService from "@/services/bookingService";
import * as eventService from "@/services/eventService";
import {
  apiError,
  makeBooking,
  makeEvent,
  makeUser,
  renderWithProviders,
  signIn,
} from "@/test/helpers";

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

vi.mock("@/services/bookingService", () => ({
  bookTickets: vi.fn(),
  myBookings: vi.fn(),
  cancelBooking: vi.fn(),
}));

vi.mock("@/services/authService", () => ({
  login: vi.fn(),
  register: vi.fn(),
  me: vi.fn(),
}));

function renderDetails() {
  return renderWithProviders(
    <Routes>
      <Route path="/events/:eventId" element={<EventDetailsPage />} />
      <Route path="/login" element={<h1>Login page</h1>} />
      <Route path="/bookings" element={<h1>Bookings page</h1>} />
    </Routes>,
    { route: "/events/1" },
  );
}

describe("EventDetailsPage", () => {
  beforeEach(() => {
    vi.mocked(eventService.getEvent).mockResolvedValue(
      makeEvent({ ticket_price: "12.34", available_seats: 5, seats_booked: 95 }),
    );
  });

  it("shows the event and its live availability", async () => {
    renderDetails();

    expect(await screen.findByTestId("event-detail-name")).toHaveTextContent("Aurora Live");
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("95")).toBeInTheDocument();
  });

  it("updates the total as the quantity changes", async () => {
    const user = userEvent.setup();
    renderDetails();
    await screen.findByTestId("event-detail-name");

    expect(screen.getByTestId("booking-total")).toHaveTextContent("$12.34");

    await user.click(screen.getByTestId("quantity-increase"));

    expect(screen.getByTestId("booking-total")).toHaveTextContent("$24.68");
  });

  it("stops the quantity at the remaining inventory", async () => {
    const user = userEvent.setup();
    renderDetails();
    await screen.findByTestId("event-detail-name");

    for (let index = 0; index < 10; index += 1) {
      await user.click(screen.getByTestId("quantity-increase"));
    }

    expect(screen.getByTestId("quantity-input")).toHaveValue(5);
    expect(screen.getByTestId("booking-total")).toHaveTextContent("$61.70");
  });

  it("invites an anonymous visitor to sign in instead of booking", async () => {
    renderDetails();

    const link = await screen.findByTestId("booking-signin-link");
    expect(link).toHaveAttribute("href", "/login?returnTo=%2Fevents%2F1");
  });

  it("does not allow booking a sold-out event", async () => {
    vi.mocked(eventService.getEvent).mockResolvedValue(makeEvent({ available_seats: 0 }));
    renderDetails();

    expect(await screen.findByText(/Every seat is booked/)).toBeInTheDocument();
    expect(screen.getByTestId("quantity-input")).toBeDisabled();
  });

  it("does not allow booking an event that has already started", async () => {
    vi.mocked(eventService.getEvent).mockResolvedValue(
      makeEvent({ event_datetime: "2020-01-01T18:00:00Z" }),
    );
    renderDetails();

    expect(await screen.findByText(/already started and can no longer be booked/)).toBeInTheDocument();
    expect(screen.getByTestId("quantity-input")).toBeDisabled();
  });

  it("shows the confirmation panel with the booking reference after booking", async () => {
    signIn(makeUser());
    vi.mocked(bookingService.bookTickets).mockResolvedValue(makeBooking());
    const user = userEvent.setup();
    renderDetails();
    await screen.findByTestId("event-detail-name");

    await user.click(screen.getByTestId("book-confirm-button"));

    expect(await screen.findByTestId("booking-confirmation")).toBeInTheDocument();
    expect(screen.getByTestId("booking-confirmation-reference")).toHaveTextContent("SW-7K3M9QX2");
    expect(bookingService.bookTickets).toHaveBeenCalledWith(1, 1);
  });

  it("reports a lost inventory race inline instead of failing silently", async () => {
    signIn(makeUser());
    vi.mocked(bookingService.bookTickets).mockRejectedValue(
      apiError(409, "INSUFFICIENT_SEATS", "There are not enough seats left for this event."),
    );
    const user = userEvent.setup();
    renderDetails();
    await screen.findByTestId("event-detail-name");

    await user.click(screen.getByTestId("book-confirm-button"));

    expect(await screen.findByTestId("booking-error")).toHaveTextContent(
      "There are not enough seats left for this event.",
    );
  });
});
