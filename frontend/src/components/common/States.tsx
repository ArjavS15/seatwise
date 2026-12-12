import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApiError } from "@/services/api";
import { cn } from "@/lib/utils";

/** Loading placeholder; the variant matches the shape of the content that will replace it. */
export function LoadingState({
  variant = "cards",
  count = 3,
  label = "Loading",
}: {
  variant?: "cards" | "rows" | "detail";
  count?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" data-testid="loading-state" className="space-y-3">
      <span className="sr-only">{label}</span>
      {variant === "detail" ? (
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className={cn(
              "flex items-center gap-4 rounded-xl border border-border p-4",
              variant === "rows" && "h-16",
            )}
          >
            <Skeleton className="h-10 w-10 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            {variant === "cards" && <Skeleton className="h-9 w-24" />}
          </div>
        ))
      )}
    </div>
  );
}

/** Failure state with the server's message and a retry affordance. */
export function ErrorState({
  error,
  onRetry,
  title = "Something went wrong",
}: {
  error: ApiError | null;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div
      role="alert"
      data-testid="error-state"
      className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-6"
    >
      <div className="flex items-center gap-2 text-status-danger">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
        <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
      </div>
      <p className="max-w-xl text-sm text-muted-foreground">
        {error?.message ?? "The request could not be completed."}
      </p>
      {error?.code && (
        <code className="font-mono text-xs text-muted-foreground">{error.code}</code>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="error-retry">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  );
}

/** Empty state that explains what would appear here and how to get there. */
export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div
      data-testid="empty-state"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center"
    >
      <div className="text-muted-foreground" aria-hidden="true">
        {icon ?? <Inbox className="h-8 w-8" />}
      </div>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {action}
    </div>
  );
}
