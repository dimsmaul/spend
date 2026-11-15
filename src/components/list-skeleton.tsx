import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Pulsing placeholder cards while a list is loading. `columns` mirrors the real grid. */
export const CardGridSkeleton: React.FC<{ count?: number; columns?: 1 | 2 | 3 }> = ({ count = 4, columns = 2 }) => (
  <div
    aria-busy="true"
    data-testid="list-skeleton"
    className={`grid gap-4 ${columns === 1 ? "" : columns === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"}`}
  >
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="space-y-3 rounded-lg border p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
        <Skeleton className="h-2 w-full" />
        <div className="flex justify-between">
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
    ))}
  </div>
);

/** Pulsing placeholder rows for table-like or stacked lists. */
export const RowsSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div aria-busy="true" data-testid="list-skeleton" className="space-y-2">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
        <Skeleton className="h-9 w-9 rounded-md" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3 w-1/4" />
        </div>
        <Skeleton className="h-4 w-20" />
      </div>
    ))}
  </div>
);
