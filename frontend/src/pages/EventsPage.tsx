import { RefreshCw, SearchX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PageHeader } from "@/components/common/PageHeader";
import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { EventCard } from "@/components/events/EventCard";
import {
  EMPTY_FILTERS,
  FilterPanel,
  hasActiveFilters,
  toSearchQuery,
  type EventFilterState,
} from "@/components/events/FilterPanel";
import { SearchBar } from "@/components/events/SearchBar";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { searchEvents } from "@/services/eventService";

const PAGE_SIZE = 9;

export default function EventsPage() {
  const [filters, setFilters] = useState<EventFilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  // Typing is debounced so the API is not queried on every keystroke.
  const debouncedFilters = useDebouncedValue(filters, 350);
  const query = useMemo(() => toSearchQuery(debouncedFilters), [debouncedFilters]);
  const queryKey = JSON.stringify(query);

  useEffect(() => {
    setPage(1);
  }, [queryKey]);

  const state = useAsync(
    () => searchEvents({ ...query, page, page_size: PAGE_SIZE }),
    [queryKey, page],
  );

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Discovery"
        title="Upcoming events"
        description="Search by name, then narrow by venue, category, dates and price. Availability is live."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={state.reload}
            data-testid="events-refresh-button"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <div className="space-y-4">
        <SearchBar
          value={filters.name}
          onChange={(name) => setFilters((current) => ({ ...current, name }))}
        />
        <FilterPanel filters={filters} onChange={setFilters} onClear={clearFilters} />
      </div>

      <div className="mt-8" data-testid="events-results">
        {state.loading && <LoadingState variant="cards" count={6} label="Loading events" />}

        {!state.loading && state.error && (
          <ErrorState error={state.error} onRetry={state.reload} title="Events could not load" />
        )}

        {!state.loading && !state.error && state.data && (
          <>
            {state.data.items.length === 0 ? (
              <EmptyState
                icon={<SearchX className="h-8 w-8" />}
                title="No events match these filters"
                description={
                  hasActiveFilters(filters)
                    ? "Try a broader search, a different category, or clear the filters to see everything that is on."
                    : "There are no upcoming events yet. Check back soon."
                }
                action={
                  hasActiveFilters(filters) ? (
                    <Button
                      variant="outline"
                      onClick={clearFilters}
                      data-testid="events-empty-clear-button"
                    >
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {state.data.items.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
                <div className="mt-8">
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
      </div>
    </div>
  );
}
