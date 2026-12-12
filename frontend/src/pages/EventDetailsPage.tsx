import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  Ticket,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { EventAvailabilityBadge } from "@/components/common/StatusBadges";
import { ErrorState, LoadingState } from "@/components/common/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { formatCurrency, formatDateTime, hasStarted } from "@/lib/format";
import { toApiError, type ApiError } from "@/services/api";
import { bookTickets } from "@/services/bookingService";
import { getEvent } from "@/services/eventService";
import { EVENT_CATEGORIES, type BookingItem } from "@/types";

function categoryLabel(category: string): string {
  return EVENT_CATEGORIES.find((entry) => entry.value === category)?.label ?? category;
}

function BookingConfirmation({ booking }: { booking: BookingItem }) {
  return (
    <Card data-testid="booking-confirmation" className="border-foreground">
      <CardHeader className="gap-2">
        <div className="flex items-center gap-2 text-status-success">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          <p className="font-display text-sm font-semibold uppercase tracking-wide">
            Booking confirmed
          </p>
        </div>
        <CardTitle className="text-2xl">
          <span className="font-mono" data-testid="booking-confirmation-reference">
            {booking.booking_reference}
          </span>
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Keep this reference — it identifies your booking for support and cancellation.
        </p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4">
          <div>
            <dt className="label-caps">Event</dt>
            <dd className="mt-1">{booking.event.name}</dd>
          </div>
          <div>
            <dt className="label-caps">Venue</dt>
            <dd className="mt-1">{booking.event.venue}</dd>
          </div>
          <div>
            <dt className="label-caps">Tickets</dt>
            <dd className="mt-1">{booking.tickets}</dd>
          </div>
          <div>
            <dt className="label-caps">Price each</dt>
            <dd className="mt-1">{formatCurrency(booking.ticket_price_at_booking)}</dd>
          </div>
          <div>
            <dt className="label-caps">Total paid</dt>
            <dd className="mt-1 font-display text-base font-semibold">
              {formatCurrency(booking.total_price)}
            </dd>
          </div>
          <div>
            <dt className="label-caps">Booked on</dt>
            <dd className="mt-1 font-mono text-xs">{formatDateTime(booking.booking_datetime)}</dd>
          </div>
        </dl>
        <div className="flex items-center gap-2">
          <Badge variant="success">Confirmed</Badge>
          <span className="text-xs text-muted-foreground">
            {formatDateTime(booking.event.event_datetime)}
          </span>
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
          <Button asChild className="flex-1">
            <Link to="/bookings" data-testid="confirmation-my-bookings-link">
              Go to my bookings
            </Link>
          </Button>
          <Button variant="outline" asChild className="flex-1">
            <Link to="/events" data-testid="confirmation-more-events-link">
              Book another event
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const { status } = useAuth();

  const eventState = useAsync(() => getEvent(id), [id]);

  const [tickets, setTickets] = useState(1);
  const [confirmation, setConfirmation] = useState<BookingItem | null>(null);
  const [bookingError, setBookingError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);

  const event = eventState.data;

  useEffect(() => {
    setTickets(1);
    setConfirmation(null);
    setBookingError(null);
  }, [event?.id]);

  if (Number.isNaN(id)) {
    return <ErrorState error={{ status: 404, code: "NOT_FOUND", message: "Event not found." }} />;
  }

  if (eventState.loading) {
    return <LoadingState variant="detail" label="Loading event" />;
  }

  if (eventState.error || !event) {
    return (
      <ErrorState
        error={
          eventState.error ?? {
            status: 404,
            code: "NOT_FOUND",
            message: "This event could not be found.",
          }
        }
        onRetry={eventState.reload}
        title="Event unavailable"
      />
    );
  }

  const started = hasStarted(event.event_datetime);
  const soldOut = event.available_seats === 0;
  const maxTickets = Math.max(1, event.available_seats);
  const total = Number(event.ticket_price) * tickets;
  const canBook = !started && !soldOut && status === "authenticated";
  const loginPath = `/login?returnTo=${encodeURIComponent(`/events/${event.id}`)}`;

  function changeTickets(next: number) {
    if (Number.isNaN(next)) return;
    setTickets(Math.min(Math.max(1, next), maxTickets));
  }

  async function confirmBooking() {
    if (!event) return;
    setPending(true);
    setBookingError(null);
    try {
      const booking = await bookTickets(event.id, tickets);
      setConfirmation(booking);
      toast.success(`Booked ${booking.tickets} ticket${booking.tickets === 1 ? "" : "s"}`, {
        description: `Reference ${booking.booking_reference}`,
      });
      eventState.reload();
    } catch (cause) {
      const apiError = toApiError(cause);
      setBookingError(apiError);
      if (apiError.status === 409 || apiError.code === "INSUFFICIENT_SEATS") {
        eventState.reload();
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground"
        data-testid="event-back-link"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All events
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <article>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline">{categoryLabel(event.category)}</Badge>
            <code className="font-mono text-xs text-muted-foreground">{event.event_code}</code>
            <EventAvailabilityBadge
              availableSeats={event.available_seats}
              eventDateTime={event.event_datetime}
            />
          </div>

          <h1
            className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl"
            data-testid="event-detail-name"
          >
            {event.name}
          </h1>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {event.venue}
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {formatDateTime(event.event_datetime)}
            </span>
          </div>

          <div className="mt-8 border-t border-border pt-8">
            <h2 className="label-caps">About this event</h2>
            <p className="mt-3 max-w-2xl whitespace-pre-line leading-relaxed text-foreground/90">
              {event.description}
            </p>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
            <div className="bg-background p-4">
              <dt className="label-caps">Ticket price</dt>
              <dd className="mt-1 font-display text-xl font-semibold">
                {formatCurrency(event.ticket_price)}
              </dd>
            </div>
            <div className="bg-background p-4">
              <dt className="label-caps">Available</dt>
              <dd className="mt-1 font-display text-xl font-semibold">
                {event.available_seats}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  of {event.total_seats}
                </span>
              </dd>
            </div>
            <div className="col-span-2 bg-background p-4 sm:col-span-1">
              <dt className="label-caps">Booked</dt>
              <dd className="mt-1 font-display text-xl font-semibold">{event.seats_booked}</dd>
            </div>
          </dl>
        </article>

        <aside className="lg:sticky lg:top-24">
          {confirmation ? (
            <BookingConfirmation booking={confirmation} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Reserve seats</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {formatCurrency(event.ticket_price)} per ticket
                </p>
              </CardHeader>
              <CardContent className="space-y-5">
                <div>
                  <label
                    htmlFor="ticket-quantity"
                    className="label-caps mb-2 block"
                  >
                    Number of tickets
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => changeTickets(tickets - 1)}
                      disabled={tickets <= 1}
                      aria-label="Decrease ticket quantity"
                      data-testid="quantity-decrease"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Input
                      id="ticket-quantity"
                      type="number"
                      min={1}
                      max={maxTickets}
                      value={tickets}
                      onChange={(change) => changeTickets(Number(change.target.value))}
                      className="h-9 w-20 text-center font-mono"
                      disabled={soldOut || started}
                      data-testid="quantity-input"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => changeTickets(tickets + 1)}
                      disabled={tickets >= maxTickets}
                      aria-label="Increase ticket quantity"
                      data-testid="quantity-increase"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      {event.available_seats} left
                    </span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between border-t border-border pt-4">
                  <span className="label-caps">Total</span>
                  <span className="font-display text-2xl font-extrabold" data-testid="booking-total">
                    {formatCurrency(total)}
                  </span>
                </div>

                {started && (
                  <p className="flex items-center gap-2 rounded-md border border-border p-3 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    This event has already started and can no longer be booked.
                  </p>
                )}

                {!started && soldOut && (
                  <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
                    Every seat is booked. Check back — an administrator can add capacity, and
                    cancellations return seats to inventory.
                  </p>
                )}

                {bookingError && (
                  <p
                    role="alert"
                    data-testid="booking-error"
                    className="rounded-md border border-border p-3 text-sm text-status-danger"
                  >
                    {bookingError.message}
                  </p>
                )}

                {status === "anonymous" ? (
                  <Button size="lg" className="w-full" asChild disabled={started || soldOut}>
                    <Link
                      to={loginPath}
                      data-testid="booking-signin-link"
                      aria-disabled={started || soldOut}
                    >
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      Sign in to book
                    </Link>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={confirmBooking}
                    disabled={!canBook || pending}
                    data-testid="book-confirm-button"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    {pending ? "Booking…" : `Book ${tickets} ticket${tickets === 1 ? "" : "s"}`}
                  </Button>
                )}

                <p className="text-xs text-muted-foreground">
                  Availability is checked on the server when you confirm. Seats are held only
                  for a successful booking.
                </p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
