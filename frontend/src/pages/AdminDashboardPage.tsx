import { Armchair, CalendarCheck, CalendarRange, Plus, Settings2, Ticket } from "lucide-react";
import { Link } from "react-router-dom";

import { StatCard } from "@/components/admin/StatCard";
import { PageHeader } from "@/components/common/PageHeader";
import { ErrorState, LoadingState } from "@/components/common/States";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAsync } from "@/hooks/useAsync";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { getAdminStats, listEvents } from "@/services/eventService";

export default function AdminDashboardPage() {
  const stats = useAsync(() => getAdminStats(), []);
  const upcoming = useAsync(() => listEvents({ page: 1, page_size: 5 }), []);

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Dashboard"
        description="Live totals across the catalogue, and the next events on sale."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/events" data-testid="dashboard-manage-events-link">
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                Manage events
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/admin/events?create=1" data-testid="dashboard-create-event-link">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create event
              </Link>
            </Button>
          </>
        }
      />

      {stats.error && <ErrorState error={stats.error} onRetry={stats.reload} title="Statistics unavailable" />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total events"
          value={stats.data?.total_events ?? 0}
          hint="Every event in the catalogue"
          icon={<CalendarRange className="h-4 w-4" />}
          loading={stats.loading}
          testId="stat-total-events"
        />
        <StatCard
          label="Upcoming events"
          value={stats.data?.upcoming_events ?? 0}
          hint="Events that have not started"
          icon={<CalendarCheck className="h-4 w-4" />}
          loading={stats.loading}
          testId="stat-upcoming-events"
        />
        <StatCard
          label="Total bookings"
          value={stats.data?.total_bookings ?? 0}
          hint="Includes cancelled bookings"
          icon={<Ticket className="h-4 w-4" />}
          loading={stats.loading}
          testId="stat-total-bookings"
        />
        <StatCard
          label="Seats available"
          value={stats.data?.seats_available ?? 0}
          hint="Remaining across upcoming events"
          icon={<Armchair className="h-4 w-4" />}
          loading={stats.loading}
          testId="stat-seats-available"
        />
      </div>

      <Card className="mt-8">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Next events on sale</CardTitle>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/events" data-testid="dashboard-view-all-events-link">
              View all
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {upcoming.loading && <LoadingState variant="rows" count={3} />}
          {upcoming.error && (
            <ErrorState error={upcoming.error} onRetry={upcoming.reload} title="Events unavailable" />
          )}
          {!upcoming.loading && !upcoming.error && upcoming.data && (
            <ul className="divide-y divide-border" data-testid="dashboard-upcoming-list">
              {upcoming.data.items.length === 0 && (
                <li className="py-6 text-sm text-muted-foreground">
                  No upcoming events. Create one to open sales.
                </li>
              )}
              {upcoming.data.items.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center gap-3 py-3">
                  <code className="font-mono text-xs text-muted-foreground">
                    {event.event_code}
                  </code>
                  <span className="font-medium">{event.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(event.event_datetime)}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <Badge variant="outline">{formatCurrency(event.ticket_price)}</Badge>
                    <Badge variant={event.available_seats === 0 ? "danger" : "info"}>
                      {event.available_seats} left
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
