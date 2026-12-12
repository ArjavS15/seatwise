import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Dashboard metric: a label, an unmistakable number and optional supporting detail. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  loading = false,
  testId,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: ReactNode;
  loading?: boolean;
  testId: string;
}) {
  return (
    <Card className="p-5" data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <p className="label-caps">{label}</p>
        <span className="text-muted-foreground" aria-hidden="true">
          {icon}
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-9 w-20" />
      ) : (
        <p className="mt-2 font-display text-3xl font-extrabold tracking-tight">{value}</p>
      )}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}
