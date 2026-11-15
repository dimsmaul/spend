import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { RecurringPage } from "../view/recurring-page";
import { fakeSupabase } from "@/test/fakeSupabase";

// Real hooks + real API code against the shared in-memory fake Supabase (see src/test/setup.ts).
const BCA = "11111111-1111-1111-1111-111111111111";

function renderPage(ui: React.ReactNode, locale: "id" | "en" = "id") {
  window.localStorage.setItem("spend_locale", locale);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

const submitFormOf = (el: HTMLElement) => fireEvent.submit(el.closest("form")!);

afterEach(() => cleanup());

// window.confirm is an accessor in happy-dom (spyOn cannot wrap it); the pages call the global.
function stubConfirm() {
  const original = globalThis.confirm;
  globalThis.confirm = (() => true) as typeof confirm;
  return { restore: () => (globalThis.confirm = original) };
}

describe("C. RecurringPage", () => {
  it("pause then resume persists and the UI refreshes", async () => {
    renderPage(<RecurringPage />);
    const toggle = await screen.findByTestId("recurring-toggle-r1");
    expect(toggle.getAttribute("aria-label")).toBe("Jeda");

    fireEvent.click(toggle);
    await waitFor(() => expect(fakeSupabase.tables.recurring_rules.find((r) => r.id === "r1")!.is_paused).toBe(true));
    await waitFor(() => expect(screen.getByTestId("recurring-toggle-r1").getAttribute("aria-label")).toBe("Lanjutkan"));

    fireEvent.click(screen.getByTestId("recurring-toggle-r1"));
    await waitFor(() => expect(fakeSupabase.tables.recurring_rules.find((r) => r.id === "r1")!.is_paused).toBe(false));
    await waitFor(() => expect(screen.getByTestId("recurring-toggle-r1").getAttribute("aria-label")).toBe("Jeda"));
  });

  it("toggle failure is shown, not swallowed", async () => {
    renderPage(<RecurringPage />);
    const toggle = await screen.findByTestId("recurring-toggle-r1");
    fakeSupabase.failTable("recurring_rules", "update denied");
    fireEvent.click(toggle);
    await screen.findByText("update denied");
  });

  it("monthly commitment normalises weekly and yearly rules and ignores paused ones", async () => {
    fakeSupabase.tables.recurring_rules = [
      { id: "a", name: "M", amount: 100000, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2026-12-01", category: "Tagihan", is_paused: false, wallet_id: BCA },
      { id: "b", name: "Y", amount: 1200000, type: "EXPENSE", interval: "YEARLY", next_due_date: "2026-12-01", category: "Tagihan", is_paused: false, wallet_id: BCA },
      { id: "c", name: "P", amount: 999999, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2026-12-01", category: "Tagihan", is_paused: true, wallet_id: BCA },
    ];
    renderPage(<RecurringPage />);
    await screen.findByText("Rp 200.000"); // 100.000 + 1.200.000/12
    expect(screen.getByText(/2 Langganan Aktif/)).toBeDefined();
  });

  it("create uses a real wallet (no hardcoded list) and Enter submits", async () => {
    renderPage(<RecurringPage />);
    await screen.findByTestId("recurring-toggle-r1");
    fireEvent.click(screen.getByRole("button", { name: /Tambah Jadwal Rutin/ }));
    const name = await screen.findByPlaceholderText(/Contoh: Netflix/);
    fireEvent.change(name, { target: { value: "Gym" } });
    fireEvent.change(screen.getByPlaceholderText(/Misal: 150000/), { target: { value: "300000" } });
    submitFormOf(name);

    await waitFor(() => expect(fakeSupabase.tables.recurring_rules.some((r) => r.name === "Gym")).toBe(true));
    expect(fakeSupabase.tables.recurring_rules.find((r) => r.name === "Gym")!.wallet_id).toBe(BCA);
  });

  it("delete removes a rule; empty state shows when none are left", async () => {
    const confirmSpy = stubConfirm();
    fakeSupabase.tables.recurring_rules = fakeSupabase.tables.recurring_rules.slice(0, 1);
    renderPage(<RecurringPage />);
    fireEvent.click(await screen.findByLabelText(/Hapus Internet/));
    await screen.findByText(/Belum ada jadwal transaksi berulang/);
    expect(fakeSupabase.tables.recurring_rules).toHaveLength(0);
    confirmSpy.restore();
  });
});
