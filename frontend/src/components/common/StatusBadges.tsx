import { Check, Clock, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { BookingStatus } from "@/types";
import { hasStarted } from "@/lib/format";

/** Booking status always pairs colour with an icon and a word. */
export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  if (status === "CANCELLED") {
    return (
      <Badge variant="danger" data-testid="booking-status-cancelled">
        <X className="h-3 w-3" aria-hidden="true" />
        Cancelled
      </Badge>
    );
  }
  return (
    <Badge variant="success" data-testid="booking-status-confirmed">
      <Check className="h-3 w-3" aria-hidden="true" />
      Confirmed
    </Badge>
  );
}

/** Derived event state used on cards and detail pages. */
export function EventAvailabilityBadge({
  availableSeats,
  eventDateTime,
}: {
  availableSeats: number;
  eventDateTime: string;
}) {
  if (hasStarted(eventDateTime)) {
    return (
      <Badge variant="secondary" data-testid="event-status-started">
        <Clock className="h-3 w-3" aria-hidden="true" />
        Started
      </Badge>
    );
  }
  if (availableSeats === 0) {
    return (
      <Badge variant="danger" data-testid="event-status-sold-out">
        <X className="h-3 w-3" aria-hidden="true" />
        Sold out
      </Badge>
    );
  }
  if (availableSeats <= 10) {
    return (
      <Badge variant="warning" data-testid="event-status-low-stock">
        {availableSeats} seats left
      </Badge>
    );
  }
  return (
    <Badge variant="info" data-testid="event-status-available">
      {availableSeats} seats available
    </Badge>
  );
}
