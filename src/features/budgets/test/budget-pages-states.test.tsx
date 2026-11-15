import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { BudgetPage, BudgetDetailPage } from "../index";
import { fakeSupabase } from "@/test/fakeSupabase";

const PERIOD = new Date().toISOString().slice(0, 7);

function renderAt(path: string) {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/budget" element={<BudgetPage />} />
            <Route path="/budget/:id" element={<BudgetDetailPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("budget pages: empty and error states", () => {
  it("BudgetPage shows an empty state (no invented budgets) when the DB has none", async () => {
    renderAt("/budget");
    await screen.findByText("Belum ada target budget bulan ini.");
    expect(screen.queryByText("Kuliner")).toBeNull();
  });

  it("BudgetPage shows a visible translated error when loading fails", async () => {
    fakeSupabase.failTable("budgets", "db down");
    renderAt("/budget");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Gagal memuat data");
    expect(screen.queryByText("Belum ada target budget bulan ini.")).toBeNull();
  });

  it("BudgetPage renders a real budget with correct numbers and 0% (not NaN) for a zero target", async () => {
    fakeSupabase.tables.budgets.push(
      { id: "b1", category: "Kuliner", target_amount: 1000000, spent_amount: 250000, period: PERIOD },
      { id: "b2", category: "Nol", target_amount: 0, spent_amount: 0, period: PERIOD }
    );
    // spent is calculated from transactions: b1 covers Kuliner, which has 250.000 spent this month
    fakeSupabase.tables.categories.push({ id: "c-kul", name: "Kuliner" });
    fakeSupabase.tables.budget_categories.push({ budget_id: "b1", category_id: "c-kul" });
    fakeSupabase.tables.transactions = [
      { id: "t1", type: "EXPENSE", amount: 250000, category: "Kuliner", description: "x", date: `${PERIOD}-10`, wallet_id: null, created_at: "t" },
    ];
    renderAt("/budget");
    await screen.findByText("Kuliner");
    expect(screen.getByText("25%")).toBeDefined();
    expect(screen.queryByText(/NaN/)).toBeNull();
  });

  it("BudgetDetailPage: unknown id shows not-found (the old fake b1 / b-food budgets are gone)", async () => {
    renderAt("/budget/b1");
    await screen.findByText("Anggaran Tidak Ditemukan");
  });

  it("BudgetDetailPage: load error is shown as an alert", async () => {
    fakeSupabase.failTable("budgets", "db down");
    renderAt("/budget/anything");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Gagal memuat data");
  });
});

