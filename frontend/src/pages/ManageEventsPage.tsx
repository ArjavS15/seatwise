import { Armchair, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { AddSeatsDialog } from "@/components/admin/AddSeatsDialog";
import { DeleteEventDialog } from "@/components/admin/DeleteEventDialog";
import { EventFormDialog } from "@/components/admin/EventFormDialog";
import { PageHeader } from "@/components/common/PageHeader";
import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { searchEvents } from "@/services/eventService";
import type { EventItem } from "@/types";

const PAGE_SIZE = 20;

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; event: EventItem }
  | { kind: "seats"; event: EventItem }
  | { kind: "delete"; event: EventItem }
  | null;

export default function ManageEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [name, setName] = useState("");
  const debouncedName = useDebouncedValue(name, 350);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<DialogState>(() =>
    searchParams.get("create") === "1" ? { kind: "create" } : null,
  );

  useEffect(() => {
    setPage(1);
  }, [debouncedName]);

  // Administrators see past events too: they are the ones who may need to clean up or
  // extend an event that has already happened.
  const state = useAsync(
    () =>
      searchEvents({
        name: debouncedName.trim() || undefined,
        include_past: true,
        page,
        page_size: PAGE_SIZE,
      }),
    [debouncedName, page],
  );

  const closeDialog = () => {
    setDialog(null);
    if (searchParams.get("create") === "1") {
      setSearchParams({}, { replace: true });
    }
  };

  const reload = () => state.reload();

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Manage events"
        description="Create events, edit details, extend capacity and delete events that have no bookings."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={state.reload}
              data-testid="manage-events-refresh-button"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setDialog({ kind: "create" })} data-testid="create-event-button">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create event
            </Button>
          </>
        }
      />

      <div className="relative mb-4 max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Filter by event name"
          aria-label="Filter events by name"
          className="pl-9"
          data-testid="manage-events-search"
        />
      </div>

      {state.loading && <LoadingState variant="rows" count={4} label="Loading events" />}

      {!state.loading && state.error && (
        <ErrorState error={state.error} onRetry={state.reload} title="Events could not load" />
      )}

      {!state.loading && !state.error && state.data && (
        <>
          {state.data.items.length === 0 ? (
            <EmptyState
              icon={<Armchair className="h-8 w-8" />}
              title="No events found"
              description={
                name
                  ? "No event matches this name. Clear the filter to see the full catalogue."
                  : "Create the first event to open ticket sales."
              }
              action={
                <Button onClick={() => setDialog({ kind: "create" })} data-testid="empty-create-event-button">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create event
                </Button>
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[900px] text-sm" data-testid="manage-events-table">
                  <thead className="bg-muted/50 text-left">
                    <tr className="[&>th]:px-4 [&>th]:py-3 [&>th]:font-sans [&>th]:text-xs [&>th]:font-medium [&>th]:uppercase [&>th]:tracking-wide [&>th]:text-muted-foreground">
                      <th scope="col">Code</th>
                      <th scope="col">Event</th>
                      <th scope="col">Starts</th>
                      <th scope="col">Price</th>
                      <th scope="col">Seats</th>
                      <th scope="col" className="text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {state.data.items.map((event) => (
                      <tr
                        key={event.id}
                        className="align-middle [&>td]:px-4 [&>td]:py-3"
                        data-testid={`admin-event-row-${event.event_code}`}
                      >
                        <td>
                          <code className="font-mono text-xs">{event.event_code}</code>
                        </td>
                        <td>
                          <p className="font-medium">{event.name}</p>
                          <p className="text-xs text-muted-foreground">{event.venue}</p>
                        </td>
                        <td className="whitespace-nowrap text-xs">
                          {formatDateTime(event.event_datetime)}
                        </td>
                        <td className="whitespace-nowrap">{formatCurrency(event.ticket_price)}</td>
                        <td className="whitespace-nowrap font-mono text-xs">
                          {event.available_seats}/{event.total_seats}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDialog({ kind: "edit", event })}
                              data-testid={`admin-edit-${event.event_code}`}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDialog({ kind: "seats", event })}
                              data-testid={`admin-add-seats-${event.event_code}`}
                            >
                              <Armchair className="h-4 w-4" aria-hidden="true" />
                              Add seats
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete event ${event.event_code}`}
                              onClick={() => setDialog({ kind: "delete", event })}
                              data-testid={`admin-delete-${event.event_code}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6">
                <Pagination
                  page={state.data.page}
                  pageSize={state.data.page_size}
                  total={state.data.total}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </>
      )}

      {dialog?.kind === "create" && (
        <EventFormDialog mode="create" onClose={closeDialog} onSaved={reload} />
      )}
      {dialog?.kind === "edit" && (
        <EventFormDialog mode="edit" event={dialog.event} onClose={closeDialog} onSaved={reload} />
      )}
      {dialog?.kind === "seats" && (
        <AddSeatsDialog event={dialog.event} onClose={closeDialog} onSaved={reload} />
      )}
      {dialog?.kind === "delete" && (
        <DeleteEventDialog event={dialog.event} onClose={closeDialog} onDeleted={reload} />
      )}
    </div>
  );
}
