import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { AuthProvider } from "@/context/AuthContext";
import type { ApiError } from "@/services/api";
import * as authService from "@/services/authService";
import type { BookingItem, EventItem, Page, User, UserRole } from "@/types";

export const TOKEN_KEY = "seatwise.token";

export function pageOf<T>(items: T[]): Page<T> {
  return { items, total: items.length, page: 1, page_size: 20 };
}

/** The shape the Axios interceptor rejects with. */
export function apiError(status: number, code: string, message: string): ApiError {
  return { status, code, message, details: null };
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    full_name: "Test User",
    email: "user@example.com",
    role: "USER" as UserRole,
    is_active: true,
    created_at: "2026-01-01T10:00:00Z",
    ...overrides,
  };
}

export function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 1,
    event_code: "SW-TEST-001",
    name: "Aurora Live",
    description: "An evening of orchestral electronic music.",
    venue: "Phoenix Arena",
    category: "concert",
    event_datetime: "2030-06-01T18:00:00Z",
    ticket_price: "25.50",
    total_seats: 100,
    available_seats: 40,
    seats_booked: 60,
    image_url: null,
    created_at: "2026-01-01T10:00:00Z",
    updated_at: "2026-01-01T10:00:00Z",
    ...overrides,
  };
}

export function makeBooking(overrides: Partial<BookingItem> = {}): BookingItem {
  return {
    id: 11,
    booking_reference: "SW-7K3M9QX2",
    tickets: 2,
    ticket_price_at_booking: "25.50",
    total_price: "51.00",
    booking_datetime: "2026-02-01T09:30:00Z",
    status: "CONFIRMED",
    cancelled_at: null,
    event: {
      id: 1,
      event_code: "SW-TEST-001",
      name: "Aurora Live",
      venue: "Phoenix Arena",
      category: "concert",
      event_datetime: "2030-06-01T18:00:00Z",
    },
    ...overrides,
  };
}

/** Put a signed-in session in place: the stored token plus a resolved /auth/me. */
export function signIn(user: User = makeUser()): User {
  localStorage.setItem(TOKEN_KEY, "test-token");
  vi.mocked(authService.me).mockResolvedValue(user);
  return user;
}

export function renderWithProviders(
  ui: ReactElement,
  { route = "/" }: { route?: string } = {},
): RenderResult {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>{children}</AuthProvider>
      </MemoryRouter>
    );
  }
  return render(ui, { wrapper: Wrapper });
}
