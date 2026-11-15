import { useEffect, useState } from "react";

export const DEFAULT_PAGE_SIZE = 10;

/**
 * Client-side paging over an already loaded list. The page is clamped when the list shrinks
 * (e.g. deleting the last item of the last page) and reset by changing `resetKey` (filters, tabs).
 */
export function usePagination<T>(items: T[], pageSize = DEFAULT_PAGE_SIZE, resetKey: unknown = null) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);

  useEffect(() => setPage(1), [resetKey]);

  return {
    page: current,
    pageCount,
    setPage,
    pageItems: items.slice((current - 1) * pageSize, current * pageSize),
    total: items.length,
  };
}
