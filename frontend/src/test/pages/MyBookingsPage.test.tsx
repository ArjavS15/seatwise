import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import MyBookingsPage from "@/pages/MyBookingsPage";
import * as authService from "@/services/authService";
import * as bookingService from "@/services/bookingService";
import {
  makeBooking,
  makeUser,
  pageOf,
  renderWithProviders,
  signIn,
} from "@/test/helpers";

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

describe("MyBookingsPage", () => {
  beforeEach(() => {
    signIn(makeUser());
    vi.mocked(authService.me).mockResolvedValue(makeUser());
    vi.mocked(bookingService.myBookings).mockResolvedValue(
      pageOf([
        makeBooking({ id: 11, booking_reference: "SW-7K3M9QX2", status: "CONFIRMED" }),
        makeBooking({
          id: 12,
          booking_reference: "SW-CANCEL01",
          status: "CANCELLED",
          cancelled_at: "2026-02-02T10:00:00Z",
        }),
      ]),
    );
  });

  it("lists the caller's bookings with both statuses", async () => {
    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByText("SW-7K3M9QX2")).toBeInTheDocument();
    expect(screen.getByText("SW-CANCEL01")).toBeInTheDocument();
    expect(screen.getByTestId("booking-status-confirmed")).toBeInTheDocument();
    expect(screen.getByTestId("booking-status-cancelled")).toBeInTheDocument();
  });

  it("shows an empty state with a route back to events", async () => {
    vi.mocked(bookingService.myBookings).mockResolvedValue(pageOf([]));
    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("bookings-empty-browse-link")).toHaveAttribute("href", "/events");
  });

  it("cancels a booking through the confirmation dialog", async () => {
    const cancelled = makeBooking({
      id: 11,
      booking_reference: "SW-7K3M9QX2",
      status: "CANCELLED",
      cancelled_at: "2026-03-01T12:00:00Z",
    });
    vi.mocked(bookingService.cancelBooking).mockResolvedValue(cancelled);
    vi.mocked(bookingService.myBookings)
      .mockResolvedValueOnce(pageOf([makeBooking({ id: 11, booking_reference: "SW-7K3M9QX2" })]))
      .mockResolvedValue(pageOf([cancelled]));

    const user = userEvent.setup();
    renderWithProviders(<MyBookingsPage />);
    await screen.findByText("SW-7K3M9QX2");

    await user.click(screen.getByTestId("cancel-booking-button-SW-7K3M9QX2"));
    expect(await screen.findByTestId("cancel-booking-dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("cancel-dialog-confirm"));

    expect(await screen.findByTestId("booking-status-cancelled")).toBeInTheDocument();
    expect(bookingService.cancelBooking).toHaveBeenCalledWith(11);
  });

  it("keeps the booking when the dialog is dismissed", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MyBookingsPage />);
    await screen.findByText("SW-7K3M9QX2");

    await user.click(screen.getByTestId("cancel-booking-button-SW-7K3M9QX2"));
    await screen.findByTestId("cancel-booking-dialog");
    await user.click(screen.getByTestId("cancel-dialog-dismiss"));

    expect(bookingService.cancelBooking).not.toHaveBeenCalled();
    expect(await screen.findByTestId("booking-status-confirmed")).toBeInTheDocument();
  });

  it("does not offer cancellation for a booking whose event has started", async () => {
    vi.mocked(bookingService.myBookings).mockResolvedValue(
      pageOf([
        makeBooking({
          booking_reference: "SW-STARTED1",
          event: {
            id: 1,
            event_code: "SW-TEST-001",
            name: "Aurora Live",
            venue: "Phoenix Arena",
            category: "concert",
            event_datetime: "2020-01-01T18:00:00Z",
          },
        }),
      ]),
    );
    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByTestId("booking-not-cancellable")).toHaveTextContent(
      "Event has started",
    );
  });
});
