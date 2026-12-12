/** Types mirroring the API contract. Money is a decimal string in JSON, never a float. */

export type UserRole = "USER" | "ADMIN";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export type EventCategory = "concert" | "conference" | "sports" | "theatre";

export const EVENT_CATEGORIES: { value: EventCategory; label: string }[] = [
  { value: "concert", label: "Concert" },
  { value: "conference", label: "Conference" },
  { value: "sports", label: "Sports" },
  { value: "theatre", label: "Theatre" },
];

export interface EventItem {
  id: number;
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  event_datetime: string;
  ticket_price: string;
  total_seats: number;
  available_seats: number;
  seats_booked: number;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface BookingEventSummary {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  event_datetime: string;
}

export interface BookingItem {
  id: number;
  booking_reference: string;
  tickets: number;
  ticket_price_at_booking: string;
  total_price: string;
  booking_datetime: string;
  status: BookingStatus;
  cancelled_at: string | null;
  event: BookingEventSummary;
}

/** Shared pagination envelope used by every list endpoint. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface EventWritePayload {
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  event_datetime: string;
  ticket_price: string;
  /** Required on create; ignored by the API on update (inventory has its own endpoint). */
  total_seats?: number;
  image_url?: string | null;
}

export interface EventSearchQuery {
  name?: string;
  venue?: string;
  category?: EventCategory | "";
  date_from?: string;
  date_to?: string;
  min_price?: string;
  max_price?: string;
  include_past?: boolean;
  page?: number;
  page_size?: number;
}

export interface AdminStats {
  total_events: number;
  upcoming_events: number;
  total_bookings: number;
  seats_available: number;
}
