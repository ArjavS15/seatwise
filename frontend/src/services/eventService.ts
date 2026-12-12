import { api } from "@/services/api";
import type {
  AdminStats,
  EventItem,
  EventSearchQuery,
  EventWritePayload,
  Page,
} from "@/types";

/** Drop empty filter values so the URL only carries meaningful constraints. */
function cleanParams(query: EventSearchQuery): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params[key] = value as string | number | boolean;
  }
  return params;
}

export async function listEvents(
  query: EventSearchQuery = {},
): Promise<Page<EventItem>> {
  const { data } = await api.get<Page<EventItem>>("/events", {
    params: cleanParams(query),
  });
  return data;
}

export async function searchEvents(
  query: EventSearchQuery = {},
): Promise<Page<EventItem>> {
  const { data } = await api.get<Page<EventItem>>("/events/search", {
    params: cleanParams(query),
  });
  return data;
}

export async function getEvent(eventId: number): Promise<EventItem> {
  const { data } = await api.get<EventItem>(`/events/${eventId}`);
  return data;
}

export async function createEvent(payload: EventWritePayload): Promise<EventItem> {
  const { data } = await api.post<EventItem>("/events", payload);
  return data;
}

export async function updateEvent(
  eventId: number,
  payload: EventWritePayload,
): Promise<EventItem> {
  const { data } = await api.put<EventItem>(`/events/${eventId}`, payload);
  return data;
}

export async function deleteEvent(eventId: number): Promise<void> {
  await api.delete(`/events/${eventId}`);
}

export async function addSeats(eventId: number, seats: number): Promise<EventItem> {
  const { data } = await api.post<EventItem>(`/events/${eventId}/add-seats`, { seats });
  return data;
}

export async function getAdminStats(): Promise<AdminStats> {
  const { data } = await api.get<AdminStats>("/admin/stats");
  return data;
}
