import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/** Neutral placeholder used while data loads. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}
