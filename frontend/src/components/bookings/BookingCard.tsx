import { CalendarDays, MapPin, Ticket, User } from "lucide-react";
import { Link } from "react-router-dom";

import { BookingStatusBadge } from "@/components/common/StatusBadges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatCurrency, formatDateTime, hasStarted } from "@/lib/format";
import type { BookingItem } from "@/types";

/** One booking, with the action a user can take on it right now. */
export function BookingCard({
  booking,
  onCancelRequested,
}: {
  booking: BookingItem;
  onCancelRequested: (booking: BookingItem) => void;
}) {
  const cancellable =
    booking.status === "CONFIRMED" && !hasStarted(booking.event.event_datetime);

  return (
    <Card data-testid={`booking-card-${booking.booking_reference}`}>
      <CardHeader className="gap-3 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="label-caps">Booking reference</p>
            <code
              className="font-mono text-base font-medium"
              data-testid={`booking-reference-${booking.booking_reference}`}
            >
              {booking.booking_reference}
            </code>
          </div>
          <BookingStatusBadge status={booking.status} />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold tracking-tight">
            {booking.event.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {booking.event.venue}
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {formatDateTime(booking.event.event_datetime)}
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="label-caps">Tickets</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-medium">
              <Ticket className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {booking.tickets}
            </dd>
          </div>
          <div>
            <dt className="label-caps">Price each</dt>
            <dd className="mt-1 font-medium">{formatCurrency(booking.ticket_price_at_booking)}</dd>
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

        {booking.status === "CANCELLED" && booking.cancelled_at && (
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <User className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            Cancelled on {formatDateTime(booking.cancelled_at)}. The seats were returned to
            inventory.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link
              to={`/events/${booking.event.id}`}
              data-testid={`booking-event-link-${booking.booking_reference}`}
            >
              View event
            </Link>
          </Button>
          {cancellable ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onCancelRequested(booking)}
              data-testid={`cancel-booking-button-${booking.booking_reference}`}
            >
              Cancel booking
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground" data-testid="booking-not-cancellable">
              {booking.status === "CANCELLED"
                ? "Already cancelled"
                : "Event has started — cancellation closed"}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
