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
import { Input, Select, Textarea } from "@/components/ui/input";
import { dateTimeLocalToIso, isoToDateTimeLocal } from "@/lib/format";
import { toApiError, type ApiError } from "@/services/api";
import { createEvent, updateEvent } from "@/services/eventService";
import { EVENT_CATEGORIES, type EventCategory, type EventItem } from "@/types";

interface FormValues {
  event_code: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  event_datetime: string;
  ticket_price: string;
  total_seats: string;
  image_url: string;
}

function defaultStart(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  date.setHours(19, 0, 0, 0);
  return isoToDateTimeLocal(date.toISOString());
}

function initialValues(event?: EventItem): FormValues {
  if (!event) {
    return {
      event_code: "",
      name: "",
      description: "",
      venue: "",
      category: "concert",
      event_datetime: defaultStart(),
      ticket_price: "",
      total_seats: "100",
      image_url: "",
    };
  }
  return {
    event_code: event.event_code,
    name: event.name,
    description: event.description,
    venue: event.venue,
    category: event.category,
    event_datetime: isoToDateTimeLocal(event.event_datetime),
    ticket_price: event.ticket_price,
    total_seats: String(event.total_seats),
    image_url: event.image_url ?? "",
  };
}

function validate(values: FormValues, mode: "create" | "edit"): Record<string, string> {
  const errors: Record<string, string> = {};
  const code = values.event_code.trim();

  if (code.length < 3) errors.event_code = "Use at least 3 characters.";
  else if (!/^[A-Za-z0-9-]+$/.test(code))
    errors.event_code = "Use letters, digits and hyphens only.";

  if (values.name.trim().length < 3) errors.name = "Use at least 3 characters.";
  if (values.description.trim().length < 1) errors.description = "Describe the event.";
  if (values.venue.trim().length < 2) errors.venue = "Enter the venue.";
  if (!values.event_datetime) errors.event_datetime = "Choose a start date and time.";
  if (!/^\d+(\.\d{1,2})?$/.test(values.ticket_price.trim()))
    errors.ticket_price = "Use a price such as 25.50.";

  if (mode === "create") {
    const seats = Number(values.total_seats);
    if (!Number.isInteger(seats) || seats < 1)
      errors.total_seats = "Enter a whole number of at least 1.";
  }

  return errors;
}

export function EventFormDialog({
  mode,
  event,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  event?: EventItem;
  onClose: () => void;
  onSaved: (saved: EventItem) => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(event));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);

  const update = <Key extends keyof FormValues>(key: Key, value: FormValues[Key]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  async function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    const nextErrors = validate(values, mode);
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    const startIso = dateTimeLocalToIso(values.event_datetime);
    if (!startIso) {
      setErrors({ event_datetime: "Choose a valid start date and time." });
      return;
    }

    const payload = {
      event_code: values.event_code.trim().toUpperCase(),
      name: values.name.trim(),
      description: values.description.trim(),
      venue: values.venue.trim(),
      category: values.category,
      event_datetime: startIso,
      ticket_price: values.ticket_price.trim(),
      image_url: values.image_url.trim() || null,
    };

    setPending(true);
    try {
      const saved =
        mode === "create"
          ? await createEvent({ ...payload, total_seats: Number(values.total_seats) })
          : await updateEvent(event!.id, payload);
      toast.success(mode === "create" ? "Event created" : "Event updated");
      onSaved(saved);
      onClose();
    } catch (cause) {
      const apiError = toApiError(cause);
      if (apiError.code === "EVENT_CODE_ALREADY_EXISTS") {
        setErrors({ event_code: apiError.message });
      } else {
        setFormError(apiError);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        data-testid="event-form-dialog"
      >
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Create an event" : "Edit event"}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "The event opens with its full seat inventory available."
              : "Seat inventory is managed by the add-seats action, not this form."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="mt-5 space-y-4" data-testid="event-form">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Event code" required error={errors.event_code} hint="Stored in uppercase.">
              {(props) => (
                <Input
                  {...props}
                  value={values.event_code}
                  onChange={(change) => update("event_code", change.target.value)}
                  placeholder="SW-2026-001"
                  data-testid="event-form-code"
                />
              )}
            </Field>

            <Field label="Category" required>
              {(props) => (
                <Select
                  {...props}
                  value={values.category}
                  onChange={(change) => update("category", change.target.value as EventCategory)}
                  data-testid="event-form-category"
                >
                  {EVENT_CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <Field label="Event name" required error={errors.name} className="sm:col-span-2">
              {(props) => (
                <Input
                  {...props}
                  value={values.name}
                  onChange={(change) => update("name", change.target.value)}
                  placeholder="Aurora Live"
                  data-testid="event-form-name"
                />
              )}
            </Field>

            <Field label="Venue" required error={errors.venue}>
              {(props) => (
                <Input
                  {...props}
                  value={values.venue}
                  onChange={(change) => update("venue", change.target.value)}
                  placeholder="Phoenix Arena"
                  data-testid="event-form-venue"
                />
              )}
            </Field>

            <Field label="Starts at" required error={errors.event_datetime}>
              {(props) => (
                <Input
                  {...props}
                  type="datetime-local"
                  value={values.event_datetime}
                  onChange={(change) => update("event_datetime", change.target.value)}
                  data-testid="event-form-datetime"
                />
              )}
            </Field>

            <Field
              label="Ticket price"
              required
              error={errors.ticket_price}
              hint="Two decimal places, e.g. 25.50"
            >
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={values.ticket_price}
                  onChange={(change) => update("ticket_price", change.target.value)}
                  placeholder="25.50"
                  data-testid="event-form-price"
                />
              )}
            </Field>

            {mode === "create" ? (
              <Field label="Total seats" required error={errors.total_seats}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min="1"
                    step="1"
                    value={values.total_seats}
                    onChange={(change) => update("total_seats", change.target.value)}
                    data-testid="event-form-seats"
                  />
                )}
              </Field>
            ) : (
              <div className="flex flex-col justify-end pb-2 text-xs text-muted-foreground">
                <span className="label-caps mb-1">Inventory</span>
                {event!.available_seats} available of {event!.total_seats} — use “Add seats” to
                increase it.
              </div>
            )}

            <Field label="Image URL" error={errors.image_url} className="sm:col-span-2">
              {(props) => (
                <Input
                  {...props}
                  value={values.image_url}
                  onChange={(change) => update("image_url", change.target.value)}
                  placeholder="https://example.com/event.jpg"
                  data-testid="event-form-image"
                />
              )}
            </Field>

            <Field label="Description" required error={errors.description} className="sm:col-span-2">
              {(props) => (
                <Textarea
                  {...props}
                  value={values.description}
                  onChange={(change) => update("description", change.target.value)}
                  placeholder="What should attendees expect?"
                  data-testid="event-form-description"
                />
              )}
            </Field>
          </div>

          {formError && (
            <p role="alert" className="rounded-md border border-border p-3 text-sm text-status-danger">
              {formError.message}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={pending}
              data-testid="event-form-cancel"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending} data-testid="event-form-submit">
              {pending ? "Saving…" : mode === "create" ? "Create event" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
