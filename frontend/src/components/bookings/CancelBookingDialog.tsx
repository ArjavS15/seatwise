import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toApiError, type ApiError } from "@/services/api";
import { cancelBooking } from "@/services/bookingService";
import type { BookingItem } from "@/types";

/** Confirmation dialog for the destructive, irreversible cancellation action. */
export function CancelBookingDialog({
  booking,
  onClose,
  onCancelled,
}: {
  booking: BookingItem;
  onClose: () => void;
  onCancelled: (updated: BookingItem) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const updated = await cancelBooking(booking.id);
      toast.success(`Booking ${updated.booking_reference} cancelled`, {
        description: `${updated.tickets} seat${updated.tickets === 1 ? "" : "s"} returned to inventory.`,
      });
      onCancelled(updated);
      onClose();
    } catch (cause) {
      setError(toApiError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent data-testid="cancel-booking-dialog">
        <DialogHeader>
          <DialogTitle>Cancel this booking?</DialogTitle>
          <DialogDescription>
            Booking{" "}
            <span className="font-mono text-foreground">{booking.booking_reference}</span> for{" "}
            {booking.event.name} will be cancelled and its {booking.tickets} seat
            {booking.tickets === 1 ? "" : "s"} released. This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-border p-3 text-sm text-status-danger">
            {error.message}
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={pending}
            data-testid="cancel-dialog-dismiss"
          >
            Keep booking
          </Button>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={pending}
            data-testid="cancel-dialog-confirm"
          >
            {pending ? "Cancelling…" : "Cancel booking"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
