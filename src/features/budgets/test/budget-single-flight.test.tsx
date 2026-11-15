// @ts-nocheck
import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { BudgetPage } from "../view/budget-page";
import * as budgetsApi from "../query/budgets";
import * as budgetQueries from "../query/queries";

const BUDGETS = [
  { id: "b1", category: "Kuliner", target_amount: 2000000, spent_amount: 500000, period: "2026-11" },
];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale="id">
        <MemoryRouter>
          <BudgetPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
}

describe("BudgetPage: repeated actions while a request is in flight", () => {
  afterEach(() => cleanup());

  it("submitting the create form 3 times while saving calls createBudget once", async () => {
    const g = gate();
    const createSpy = spyOn(budgetsApi, "createBudget").mockImplementation(async () => {
      await g.promise;
      return { id: "n" } as any;
    });
    spyOn(budgetQueries, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Pasang Target Baru" }));
    fireEvent.change(screen.getByPlaceholderText(/Misal: Liburan/), { target: { value: "Hiburan" } });
    const amount = screen.getByPlaceholderText(/Misal: 1500000/);
    fireEvent.change(amount, { target: { value: "1500000" } });
    const form = amount.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
    g.release();
    await new Promise((r) => setTimeout(r, 20));
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it("different rows run at once: deleting budget 1 does not block budget 2 (keyed per id)", async () => {
    const g = gate();
    const deleteSpy = spyOn(budgetsApi, "deleteBudget").mockImplementation(async () => {
      await g.promise;
    });
    spyOn(budgetQueries, "useBudgets").mockReturnValue({
      data: [...BUDGETS, { id: "b2", category: "Transport", target_amount: 1000000, spent_amount: 0, period: "2026-11" }],
      isLoading: false,
    } as any);
    const originalConfirm = globalThis.confirm;
    globalThis.confirm = () => true;
    try {
      renderPage();
      const del1 = screen.getByRole("button", { name: "Hapus Kuliner" });
      const del2 = screen.getByRole("button", { name: "Hapus Transport" });
      fireEvent.click(del1);
      fireEvent.click(del1);
      fireEvent.click(del2);
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(2));
      g.release();
      await new Promise((r) => setTimeout(r, 20));
      expect(deleteSpy).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.confirm = originalConfirm;
    }
  });

  it("clicking delete 3 times while deleting calls deleteBudget once", async () => {
    const g = gate();
    const deleteSpy = spyOn(budgetsApi, "deleteBudget").mockImplementation(async () => {
      await g.promise;
    });
    spyOn(budgetQueries, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    const originalConfirm = globalThis.confirm;
    globalThis.confirm = () => true;
    try {
      renderPage();
      const del = screen.getByRole("button", { name: "Hapus Kuliner" });
      fireEvent.click(del);
      fireEvent.click(del);
      fireEvent.click(del);
      await waitFor(() => expect(deleteSpy).toHaveBeenCalled());
      g.release();
      await new Promise((r) => setTimeout(r, 20));
      expect(deleteSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.confirm = originalConfirm;
    }
  });
});
