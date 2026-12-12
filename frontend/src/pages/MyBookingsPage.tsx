import { RefreshCw, Ticket } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { BookingCard } from "@/components/bookings/BookingCard";
import { CancelBookingDialog } from "@/components/bookings/CancelBookingDialog";
import { PageHeader } from "@/components/common/PageHeader";
import { Pagination } from "@/components/common/Pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/States";
import { Button } from "@/components/ui/button";
import { useAsync } from "@/hooks/useAsync";
import { myBookings } from "@/services/bookingService";
import type { BookingItem } from "@/types";

const PAGE_SIZE = 10;

export default function MyBookingsPage() {
  const [page, setPage] = useState(1);
  const [pendingCancellation, setPendingCancellation] = useState<BookingItem | null>(null);

  const state = useAsync(() => myBookings(page, PAGE_SIZE), [page]);

  return (
    <div>
      <PageHeader
        eyebrow="Your account"
        title="My bookings"
        description="Every ticket you have reserved, with the reference needed to manage it."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={state.reload}
            data-testid="bookings-refresh-button"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {state.loading && <LoadingState variant="rows" count={3} label="Loading your bookings" />}

      {!state.loading && state.error && (
        <ErrorState
          error={state.error}
          onRetry={state.reload}
          title="Bookings could not load"
        />
      )}

      {!state.loading && !state.error && state.data && (
        <>
          {state.data.items.length === 0 ? (
            <EmptyState
              icon={<Ticket className="h-8 w-8" />}
              title="No bookings yet"
              description="When you reserve seats, the booking reference and event details appear here."
              action={
                <Button asChild>
                  <Link to="/events" data-testid="bookings-empty-browse-link">
                    Browse events
                  </Link>
                </Button>
              }
            />
          ) : (
            <>
              <div className="space-y-4" data-testid="bookings-list">
                {state.data.items.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    onCancelRequested={setPendingCancellation}
                  />
                ))}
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

      {pendingCancellation && (
        <CancelBookingDialog
          booking={pendingCancellation}
          onClose={() => setPendingCancellation(null)}
          onCancelled={() => state.reload()}
        />
      )}
    </div>
  );
}
