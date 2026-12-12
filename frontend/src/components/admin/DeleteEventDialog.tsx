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
import { deleteEvent } from "@/services/eventService";
import type { EventItem } from "@/types";

export function DeleteEventDialog({
  event,
  onClose,
  onDeleted,
}: {
  event: EventItem;
  onClose: () => void;
  onDeleted: (event: EventItem) => void;
}) {
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setError(null);
    setPending(true);
    try {
      await deleteEvent(event.id);
      toast.success("Event deleted", { description: `${event.event_code} was removed.` });
      onDeleted(event);
      onClose();
    } catch (cause) {
      setError(toApiError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent data-testid="delete-event-dialog">
        <DialogHeader>
          <DialogTitle>Delete this event?</DialogTitle>
          <DialogDescription>
            <span className="font-mono text-foreground">{event.event_code}</span> — {event.name}
            . Events with bookings cannot be deleted, because that would destroy ticket
            history.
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
            data-testid="delete-event-cancel"
          >
            Keep event
          </Button>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={pending}
            data-testid="delete-event-confirm"
          >
            {pending ? "Deleting…" : "Delete event"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
