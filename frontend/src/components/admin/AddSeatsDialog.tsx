import { useState } from "react";
import { toast } from "sonner";

import { Field } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toApiError, type ApiError } from "@/services/api";
import { addSeats } from "@/services/eventService";
import type { EventItem } from "@/types";

export function AddSeatsDialog({
  event,
  onClose,
  onSaved,
}: {
  event: EventItem;
  onClose: () => void;
  onSaved: (updated: EventItem) => void;
}) {
  const [seats, setSeats] = useState("10");
  const [error, setError] = useState<ApiError | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    const quantity = Number(seats);
    if (!Number.isInteger(quantity) || quantity < 1) {
      setFieldError("Enter a whole number of at least 1.");
      return;
    }
    setFieldError(null);
    setError(null);
    setPending(true);
    try {
      const updated = await addSeats(event.id, quantity);
      toast.success(`${quantity} seat${quantity === 1 ? "" : "s"} added`, {
        description: `${updated.event_code} now has ${updated.available_seats} available of ${updated.total_seats}.`,
      });
      onSaved(updated);
      onClose();
    } catch (cause) {
      setError(toApiError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent data-testid="add-seats-dialog">
        <DialogHeader>
          <DialogTitle>Add seats</DialogTitle>
          <DialogDescription>
            {event.name} currently has {event.available_seats} available of {event.total_seats}.
            Added seats increase both numbers, so existing bookings are preserved.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="Seats to add" required error={fieldError}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min="1"
                step="1"
                value={seats}
                onChange={(change) => setSeats(change.target.value)}
                data-testid="add-seats-input"
              />
            )}
          </Field>

          {error && (
            <p role="alert" className="rounded-md border border-border p-3 text-sm text-status-danger">
              {error.message}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={pending}
              data-testid="add-seats-cancel"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending} data-testid="add-seats-submit">
              {pending ? "Adding…" : "Add seats"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
