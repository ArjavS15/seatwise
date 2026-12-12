import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Navbar } from "@/components/layout/Navbar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import LoginPage from "@/pages/LoginPage";
import MyBookingsPage from "@/pages/MyBookingsPage";
import * as authService from "@/services/authService";
import * as bookingService from "@/services/bookingService";
import { makeBooking, makeUser, pageOf, renderWithProviders, signIn } from "@/test/helpers";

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

function DialogHarness() {
  const [open, setOpen] = useState(true);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent data-testid="dialog-content">
        <DialogTitle>Cancel this booking?</DialogTitle>
        <DialogDescription>This cannot be undone.</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

describe("accessibility", () => {
  beforeEach(() => {
    vi.mocked(authService.me).mockRejectedValue(new Error("no session"));
    vi.mocked(bookingService.myBookings).mockResolvedValue(pageOf([]));
  });

  it("associates form labels with their inputs", () => {
    renderWithProviders(<LoginPage />, { route: "/login" });

    expect(screen.getByLabelText(/Email/)).toHaveAttribute("type", "email");
    expect(screen.getByLabelText(/Password/)).toHaveAttribute("type", "password");
  });

  it("gives icon-only controls accessible names", async () => {
    signIn(makeUser());
    renderWithProviders(<Navbar />);

    expect(await screen.findByTestId("theme-toggle")).toHaveAccessibleName(
      "Switch to dark theme",
    );
  });

  it("exposes the dialog with a title and description", async () => {
    render(<DialogHarness />);

    const dialog = await screen.findByTestId("dialog-content");
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAccessibleName("Cancel this booking?");
  });

  it("closes a dialog with the Escape key", async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    await screen.findByTestId("dialog-content");

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByTestId("dialog-content")).not.toBeInTheDocument());
  });

  it("moves focus into the dialog when it opens", async () => {
    render(<DialogHarness />);

    const dialog = await screen.findByTestId("dialog-content");
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });

  it("moves focus into the cancellation dialog from the bookings list", async () => {
    signIn(makeUser());
    vi.mocked(bookingService.myBookings).mockResolvedValue(
      pageOf([makeBooking({ booking_reference: "SW-FOCUS01" })]),
    );
    const user = userEvent.setup();
    renderWithProviders(<MyBookingsPage />, { route: "/bookings" });

    await user.click(await screen.findByTestId("cancel-booking-button-SW-FOCUS01"));
    const dialog = await screen.findByTestId("cancel-booking-dialog");

    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });

  it("gives every interactive element a data-testid", async () => {
    // The brief requires a test id on every interactive element; this guard keeps it true
    // as screens change.
    renderWithProviders(<LoginPage />, { route: "/login" });
    await screen.findByTestId("login-form");

    const interactive = document.querySelectorAll("button, a[href], input, select, textarea");
    expect(interactive.length).toBeGreaterThan(0);

    const missing = Array.from(interactive)
      .filter((element) => !element.hasAttribute("data-testid"))
      .map((element) => element.outerHTML.slice(0, 100));

    expect(missing).toEqual([]);
  });
});
