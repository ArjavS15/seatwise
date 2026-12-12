import { api } from "@/services/api";
import type { BookingItem, Page } from "@/types";

export async function bookTickets(eventId: number, tickets: number): Promise<BookingItem> {
  const { data } = await api.post<BookingItem>(`/events/${eventId}/book`, { tickets });
  return data;
}

export async function myBookings(
  page = 1,
  pageSize = 20,
): Promise<Page<BookingItem>> {
  const { data } = await api.get<Page<BookingItem>>("/bookings/me", {
    params: { page, page_size: pageSize },
  });
  return data;
}

export async function cancelBooking(bookingId: number): Promise<BookingItem> {
  const { data } = await api.post<BookingItem>(`/bookings/${bookingId}/cancel`);
  return data;
}
