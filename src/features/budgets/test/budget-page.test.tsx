// @ts-nocheck
import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { BudgetPage } from "../view/budget-page";
import * as budgetsApi from "../query/budgets";
import * as useDataHooks from "../query/queries";

const BUDGETS = [
  { id: "b1", category: "Kuliner", target_amount: 2000000, spent_amount: 500000, period: "2026-11" },
];

function renderPage(ui: React.ReactElement, locale: "id" | "en" = "id") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale={locale}>
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe("BudgetPage: Enter submits dialog forms", () => {
  afterEach(() => cleanup());

  it("submitting create form (Enter) calls createBudget", async () => {
    const createSpy = spyOn(budgetsApi, "createBudget").mockResolvedValue({ id: "n" } as any);
    spyOn(useDataHooks, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    renderPage(<BudgetPage />);

    fireEvent.click(screen.getByRole("button", { name: "Pasang Target Baru" }));
    fireEvent.change(screen.getByPlaceholderText(/Misal: Liburan/), { target: { value: "Hiburan" } });
    const amount = screen.getByPlaceholderText(/Misal: 1500000/);
    fireEvent.change(amount, { target: { value: "1500000" } });

    // Enter in an input inside a <form> triggers implicit submit; happy-dom: submit the form
    fireEvent.submit(amount.closest("form")!);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      expect(createSpy.mock.calls[0][0]).toMatchObject({ category: "Hiburan", target_amount: 1500000 });
    });
  });

  it("primary dialog button is type=submit, cancel is type=button", () => {
    spyOn(useDataHooks, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    renderPage(<BudgetPage />);
    fireEvent.click(screen.getByRole("button", { name: "Pasang Target Baru" }));
    expect(screen.getByRole("button", { name: "Simpan Target" }).getAttribute("type")).toBe("submit");
    expect(screen.getByRole("button", { name: "Batal" }).getAttribute("type")).toBe("button");
  });

  it("empty form submit does not call createBudget (validation kept)", async () => {
    const createSpy = spyOn(budgetsApi, "createBudget").mockResolvedValue({ id: "n" } as any);
    createSpy.mockClear();
    spyOn(useDataHooks, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    renderPage(<BudgetPage />);
    fireEvent.click(screen.getByRole("button", { name: "Pasang Target Baru" }));
    fireEvent.submit(screen.getByPlaceholderText(/Misal: 1500000/).closest("form")!);
    await new Promise((r) => setTimeout(r, 50));
    expect(createSpy).not.toHaveBeenCalled();
  });
});

describe("Budget i18n locale switch", () => {
  afterEach(() => cleanup());

  it("BudgetPage renders English when locale=en and Indonesian when id", () => {
    spyOn(useDataHooks, "useBudgets").mockReturnValue({ data: BUDGETS, isLoading: false } as any);
    renderPage(<BudgetPage />, "en");
    expect(screen.getByText("Budget Targets")).toBeDefined();
    expect(screen.getByRole("button", { name: "Set New Target" })).toBeDefined();
    cleanup();
    renderPage(<BudgetPage />, "id");
    expect(screen.getByText("Target Budget")).toBeDefined();
  });
});
