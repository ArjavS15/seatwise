import type { AxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it } from "vitest";

import { api } from "@/services/api";
import * as authService from "@/services/authService";
import * as bookingService from "@/services/bookingService";
import * as eventService from "@/services/eventService";
import type { EventItem } from "@/types";

const originalAdapter = api.defaults.adapter;

function respond(config: AxiosRequestConfig, data: unknown, status = 200) {
  return Promise.resolve({
    data,
    status,
    statusText: "OK",
    headers: {},
    config: config as never,
  });
}

function captureAdapter(captured: { config?: AxiosRequestConfig }, data: unknown) {
  return (config: AxiosRequestConfig) => {
    captured.config = config;
    return respond(config, data);
  };
}

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

const sampleEvent: EventItem = {
  id: 1,
  event_code: "SW-001",
  name: "Aurora Live",
  description: "d",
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
};

describe("eventService", () => {
  it("drops empty filters instead of sending blank query parameters", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { items: [], total: 0, page: 1, page_size: 20 });

    await eventService.searchEvents({
      name: "jazz",
      venue: "",
      category: undefined,
      include_past: true,
      min_price: "10.00",
    });

    expect(captured.config?.url).toBe("/events/search");
    expect(captured.config?.params).toEqual({
      name: "jazz",
      include_past: true,
      min_price: "10.00",
    });
  });

  it("uses the documented paths for listing and detail", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { items: [], total: 0, page: 1, page_size: 20 });

    await eventService.listEvents({ page: 2, page_size: 9 });
    expect(captured.config?.url).toBe("/events");
    expect(captured.config?.params).toEqual({ page: 2, page_size: 9 });
  });

  it("returns the created event from the create endpoint", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, sampleEvent);

    const created = await eventService.createEvent({
      event_code: "SW-001",
      name: "Aurora Live",
      description: "d",
      venue: "Phoenix Arena",
      category: "concert",
      event_datetime: "2030-06-01T18:00:00Z",
      ticket_price: "25.50",
      total_seats: 100,
    });

    expect(captured.config?.method).toBe("post");
    expect(captured.config?.url).toBe("/events");
    expect(created.event_code).toBe("SW-001");
  });

  it("adds seats through the dedicated endpoint", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { ...sampleEvent, total_seats: 150 });

    const updated = await eventService.addSeats(1, 50);

    expect(captured.config?.url).toBe("/events/1/add-seats");
    expect(captured.config?.data).toBe(JSON.stringify({ seats: 50 }));
    expect(updated.total_seats).toBe(150);
  });

  it("deletes an event with the admin path", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, null);

    await eventService.deleteEvent(7);

    expect(captured.config?.method).toBe("delete");
    expect(captured.config?.url).toBe("/events/7");
  });

  it("reads dashboard statistics from /admin/stats", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, {
      total_events: 1,
      upcoming_events: 1,
      total_bookings: 2,
      seats_available: 40,
    });

    const stats = await eventService.getAdminStats();

    expect(captured.config?.url).toBe("/admin/stats");
    expect(stats.total_bookings).toBe(2);
  });
});

describe("bookingService", () => {
  it("books tickets with the quantity in the body", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, {
      id: 1,
      booking_reference: "SW-7K3M9QX2",
    });

    await bookingService.bookTickets(3, 2);

    expect(captured.config?.url).toBe("/events/3/book");
    expect(captured.config?.data).toBe(JSON.stringify({ tickets: 2 }));
  });

  it("lists the caller's bookings with pagination", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { items: [], total: 0, page: 2, page_size: 10 });

    const page = await bookingService.myBookings(2, 10);

    expect(captured.config?.url).toBe("/bookings/me");
    expect(captured.config?.params).toEqual({ page: 2, page_size: 10 });
    expect(page.page).toBe(2);
  });

  it("cancels through the booking's own path", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { id: 9, status: "CANCELLED" });

    const booking = await bookingService.cancelBooking(9);

    expect(captured.config?.url).toBe("/bookings/9/cancel");
    expect(booking.status).toBe("CANCELLED");
  });
});

describe("authService", () => {
  it("posts the registration payload", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { access_token: "t" });

    await authService.register({
      full_name: "Ada Lovelace",
      email: "ada@example.com",
      password: "Secret123!",
    });

    expect(captured.config?.url).toBe("/auth/register");
    expect(JSON.parse(String(captured.config?.data))).toMatchObject({
      email: "ada@example.com",
    });
  });

  it("posts credentials to /auth/login and reads the current user", async () => {
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { access_token: "t" });
    await authService.login("ada@example.com", "Secret123!");
    expect(captured.config?.url).toBe("/auth/login");

    api.defaults.adapter = captureAdapter(captured, { id: 1, email: "ada@example.com" });
    const me = await authService.me();
    expect(captured.config?.url).toBe("/auth/me");
    expect(me.email).toBe("ada@example.com");
  });

  it("attaches the bearer token to authenticated requests", async () => {
    localStorage.setItem("seatwise.token", "stored-token");
    const captured: { config?: AxiosRequestConfig } = {};
    api.defaults.adapter = captureAdapter(captured, { id: 1 });

    await authService.me();

    const headers = captured.config?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer stored-token");
  });
});
