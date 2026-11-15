import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, fireEvent, cleanup, renderHook, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { usePagination } from "@/hooks/use-pagination";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { ListPagination } from "@/components/list-pagination";
import { GoalsPage } from "@/features/goals/view/goals-page";
import * as goalQueries from "@/features/goals/query/queries";

afterEach(() => cleanup());

describe("usePagination", () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);

  it("slices into pages and clamps when the list shrinks", () => {
    const { result, rerender } = renderHook(({ list }) => usePagination(list, 10), { initialProps: { list: items } });
    expect(result.current.pageItems).toEqual(items.slice(0, 10));
    expect(result.current.pageCount).toBe(3);
    act(() => result.current.setPage(3));
    expect(result.current.pageItems).toEqual([21, 22, 23, 24, 25]);
    rerender({ list: items.slice(0, 12) }); // page 3 no longer exists
    expect(result.current.page).toBe(2);
    expect(result.current.pageItems).toEqual([11, 12]);
  });

  it("goes back to page 1 when the reset key changes", () => {
    const { result, rerender } = renderHook(({ key }) => usePagination(items, 10, key), { initialProps: { key: "a" } });
    act(() => result.current.setPage(2));
    expect(result.current.page).toBe(2);
    rerender({ key: "b" });
    expect(result.current.page).toBe(1);
  });
});

describe("useInfiniteList", () => {
  const items = Array.from({ length: 45 }, (_, i) => i + 1);
  const originalIO = globalThis.IntersectionObserver;
  let fire: (() => void) | null = null;

  afterEach(() => {
    globalThis.IntersectionObserver = originalIO;
    fire = null;
  });

  function mockObserver() {
    globalThis.IntersectionObserver = class {
      cb: (e: any[]) => void;
      constructor(cb: (e: any[]) => void) {
        this.cb = cb;
      }
      observe() { fire = () => this.cb([{ isIntersecting: true }]); }
      disconnect() {}
      unobserve() {}
    } as any;
  }

  it("starts with one batch and reveals the next each time the sentinel is reached", () => {
    mockObserver();
    const { result } = renderHook(() => {
      const infinite = useInfiniteList(items, 20);
      return infinite;
    });
    act(() => result.current.sentinelRef(document.createElement("div")));
    expect(result.current.visibleItems.length).toBe(20);
    expect(result.current.hasMore).toBe(true);
    act(() => fire!());
    expect(result.current.visibleItems.length).toBe(40);
    act(() => fire!());
    expect(result.current.visibleItems.length).toBe(45);
    expect(result.current.hasMore).toBe(false);
  });

  it("goes back to the first batch when the reset key changes", () => {
    mockObserver();
    const { result, rerender } = renderHook(({ key }) => useInfiniteList(items, 20, key), { initialProps: { key: "ALL" } });
    act(() => result.current.sentinelRef(document.createElement("div")));
    act(() => fire!());
    expect(result.current.visibleItems.length).toBe(40);
    rerender({ key: "EXPENSE" });
    expect(result.current.visibleItems.length).toBe(20);
  });
});

describe("ListPagination", () => {
  function renderPager(page: number, pageCount: number, onPageChange: (p: number) => void) {
    return render(
      <I18nProvider initialLocale="id">
        <ListPagination page={page} pageCount={pageCount} onPageChange={onPageChange} />
      </I18nProvider>
    );
  }

  it("renders nothing for a single page", () => {
    const { container } = renderPager(1, 1, () => {});
    expect(container.querySelector("nav") === null).toBe(true);
  });

  it("navigates with numbers and next, and does not go past the ends", () => {
    const calls: number[] = [];
    renderPager(1, 5, (p) => calls.push(p));
    fireEvent.click(screen.getByText("5"));
    fireEvent.click(screen.getByLabelText("Go to next page"));
    fireEvent.click(screen.getByLabelText("Go to previous page")); // already on page 1: ignored
    expect(calls).toEqual([5, 2]);
  });
});

describe("loading skeleton", () => {
  it("shows pulsing placeholders while goals load, not the empty state", () => {
    spyOn(goalQueries, "useGoals").mockReturnValue({ data: undefined, isLoading: true, error: null } as any);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <I18nProvider initialLocale="id">
          <MemoryRouter>
            <GoalsPage />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    );
    expect(screen.getByTestId("list-skeleton")).toBeDefined();
    expect(document.querySelector(".animate-pulse") === null).toBe(false);
    expect(screen.queryByText("Belum ada target tabungan.") === null).toBe(true);
  });
});
