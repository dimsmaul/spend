import { useEffect, useState } from "react";

/**
 * Infinite scroll over an already loaded list: shows `step` items, and reveals `step` more each time
 * the sentinel (attach `sentinelRef` to an element after the list) scrolls into view.
 * Resets to the first `step` items when `resetKey` changes (filters, tabs).
 */
export function useInfiniteList<T>(items: T[], step = 20, resetKey: unknown = null) {
  const [count, setCount] = useState(step);
  const [sentinel, setSentinel] = useState<Element | null>(null);
  const hasMore = count < items.length;

  useEffect(() => setCount(step), [resetKey, step]);

  useEffect(() => {
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setCount((c) => c + step);
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinel);
    // re-created after every reveal, so a sentinel that is still on screen keeps loading
    return () => observer.disconnect();
  }, [sentinel, hasMore, count, step]);

  return { visibleItems: items.slice(0, count), hasMore, sentinelRef: setSentinel };
}
