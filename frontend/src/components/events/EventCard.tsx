import { CalendarDays, MapPin, Ticket, Users } from "lucide-react";
import { Link } from "react-router-dom";

import { EventAvailabilityBadge } from "@/components/common/StatusBadges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDateTime, hasStarted } from "@/lib/format";
import { EVENT_CATEGORIES, type EventItem } from "@/types";

function categoryLabel(category: EventItem["category"]): string {
  return EVENT_CATEGORIES.find((entry) => entry.value === category)?.label ?? category;
}

export function EventCard({ event }: { event: EventItem }) {
  const started = hasStarted(event.event_datetime);
  const soldOut = event.available_seats === 0;
  const detailsPath = `/events/${event.id}`;

  return (
    <Card data-testid={`event-card-${event.event_code}`} className="flex flex-col">
      <CardHeader className="gap-3 pb-3">
        <div className="flex items-start justify-between gap-3">
          <p className="label-caps">{categoryLabel(event.category)}</p>
          <EventAvailabilityBadge
            availableSeats={event.available_seats}
            eventDateTime={event.event_datetime}
          />
        </div>
        <CardTitle className="leading-snug">
          <Link
            to={detailsPath}
            className="underline-offset-4 transition-colors duration-150 hover:underline"
            data-testid={`event-link-${event.event_code}`}
          >
            {event.name}
          </Link>
        </CardTitle>
        <code className="font-mono text-xs text-muted-foreground">{event.event_code}</code>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pb-3">
        <div className="flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{event.venue}</span>
        </div>
        <div className="flex items-start gap-2 text-sm">
          <CalendarDays
            className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="font-mono text-xs sm:text-sm">{formatDateTime(event.event_datetime)}</span>
        </div>
        <div className="flex items-center gap-4 border-t border-border pt-3">
          <div>
            <p className="label-caps">From</p>
            <p className="font-display text-lg font-semibold">
              {formatCurrency(event.ticket_price)}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-4 w-4" aria-hidden="true" />
            {event.seats_booked}/{event.total_seats} booked
          </div>
        </div>
      </CardContent>

      <CardFooter className="gap-2">
        <Button variant="outline" size="sm" asChild className="flex-1">
          <Link to={detailsPath} data-testid={`event-details-link-${event.event_code}`}>
            Details
          </Link>
        </Button>
        {started || soldOut ? (
          <Button
            size="sm"
            disabled
            className="flex-1"
            data-testid={`event-book-button-${event.event_code}`}
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            {soldOut && !started ? "Sold out" : "Started"}
          </Button>
        ) : (
          <Button size="sm" asChild className="flex-1">
            <Link to={detailsPath} data-testid={`event-book-link-${event.event_code}`}>
              <Ticket className="h-4 w-4" aria-hidden="true" />
              Book seats
            </Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
