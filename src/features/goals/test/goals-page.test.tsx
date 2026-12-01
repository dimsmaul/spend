import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { GoalsPage } from "../view/goals-page";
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

const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const submitFormOf = (el: HTMLElement) => fireEvent.submit(el.closest("form")!);

afterEach(() => cleanup());

// window.confirm is an accessor in happy-dom (spyOn cannot wrap it); the pages call the global.
function stubConfirm() {
  const original = globalThis.confirm;
  globalThis.confirm = (() => true) as typeof confirm;
  return { restore: () => (globalThis.confirm = original) };
}

describe("D. GoalsPage", () => {
  const goalRow = (id: string) => fakeSupabase.tables.goals.find((g) => g.id === id)!;

  it("progress is clamped and never NaN: overshoot shows Tercapai, target 0 shows 0%", async () => {
    fakeSupabase.tables.goals = [
      { id: "over", name: "Over", target_amount: 100, current_amount: 250, wallet_id: null, icon: "🚗", deadline: null },
      { id: "zero", name: "Zero", target_amount: 0, current_amount: 0, wallet_id: null, icon: null, deadline: null },
      { id: "neg", name: "Neg", target_amount: 100, current_amount: -40, wallet_id: null, icon: null, deadline: null },
    ];
    renderPage(<GoalsPage />);
    await screen.findByText("Over");
    expect(document.body.textContent).not.toContain("NaN");
    expect(screen.getByText("Tercapai")).toBeDefined();
    expect(screen.getAllByText("0%").length).toBeGreaterThanOrEqual(2);
    // "Sisa" never negative
    expect(document.body.textContent).not.toMatch(/Sisa: -/);
    // no invented deadline
    expect(document.body.textContent).not.toContain("2027-12-31");
    expect(screen.getAllByText("Tanpa tenggat").length).toBe(3);
  });

  it("edit changes name, target and the connected wallets, and keeps the saved amount", async () => {
    renderPage(<GoalsPage />);
    await screen.findByText("Dana Darurat 6 Bulan");
    const savedBefore = goalRow("g1").current_amount;
    fireEvent.click(screen.getByLabelText("Ubah Dana Darurat 6 Bulan"));
    const name = (await screen.findByLabelText("Nama Target")) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Dana Darurat 12 Bulan" } });
    fireEvent.change(screen.getByLabelText("Target Nominal"), { target: { value: "60000000" } });
    // g1 is linked to BCA: untick it and tick Mandiri
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByText("BCA"));
    fireEvent.click(dialog.getByText("Mandiri"));
    submitFormOf(name);
    await waitFor(() => expect(goalRow("g1").name).toBe("Dana Darurat 12 Bulan"));
    expect(Number(goalRow("g1").target_amount)).toBe(60000000);
    expect(Number(goalRow("g1").current_amount)).toBe(Number(savedBefore));
    await waitFor(() => expect(walletRow(BCA).goal_ids).not.toContain("g1"));
    expect(walletRow("22222222-2222-2222-2222-222222222222").goal_ids).toContain("g1");
  });

  it("create saves the emoji and leaves the deadline empty when none is picked", async () => {
    renderPage(<GoalsPage />);
    await screen.findByText("Dana Darurat 6 Bulan");
    fireEvent.click(screen.getByRole("button", { name: /Buat Target Baru/ }));
    const name = await screen.findByPlaceholderText(/Misal: Liburan Jepang/);
    fireEvent.change(name, { target: { value: "Motor" } });
    fireEvent.change(screen.getByPlaceholderText(/Misal: 25000000/), { target: { value: "30000000" } });
    submitFormOf(name);

    await waitFor(() => expect(fakeSupabase.tables.goals.some((g) => g.name === "Motor")).toBe(true));
    const row = fakeSupabase.tables.goals.find((g) => g.name === "Motor")!;
    expect(row.icon).toBe("🎯");
    expect(row.deadline).toBeNull();
    expect(walletRow(BCA).goal_ids).toContain(row.id);
  });

  it("deposit dialog only raises the goal; the wallet balance is unchanged and there is no wallet picker", async () => {
    renderPage(<GoalsPage />);
    const card = (await screen.findByText("Dana Darurat 6 Bulan")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Setor/ }));
    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    expect(screen.queryByText("Ambil dari Dompet")).toBeNull();
    fireEvent.change(amount, { target: { value: "1000000" } });
    submitFormOf(amount);

    await waitFor(() => expect(goalRow("g1").current_amount).toBe(18500000 + 1000000));
    expect(walletRow(BCA).balance).toBe(14500000);
    expect(fakeSupabase.tables.goal_transactions).toHaveLength(1);
  });

  it("a negative goal shows its real negative amount, the borrowing hint, and no NaN", async () => {
    fakeSupabase.tables.goals = [
      { id: "neg", name: "Neg", target_amount: 1000000, current_amount: -500000, wallet_id: null, icon: null, deadline: null },
    ];
    renderPage(<GoalsPage />);
    await screen.findByText("Neg");
    // card line and summary total both show the real value, not 0
    expect(screen.getAllByText(/-Rp 500\.000/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/meminjam/i)).toBeDefined();
    expect(screen.getByText("0%")).toBeDefined(); // only the percentage is clamped
    expect(screen.getByText(/Sisa: Rp 1\.500\.000/)).toBeDefined(); // target - (-500k)
    expect(document.body.textContent).not.toContain("NaN");
  });

  it("expense attributed to a goal raises it and the page shows it", async () => {
    const { createTransaction } = await import("@/features/transactions/query/transactions");
    fakeSupabase.tables.goals = [
      { id: "g1", name: "Dana", target_amount: 1000000, current_amount: 200000, wallet_id: BCA, icon: null, deadline: null },
    ];
    await createTransaction({ type: "EXPENSE", amount: 700000, category: "x", description: "x", wallet_id: BCA, goal_id: "g1" });
    renderPage(<GoalsPage />);
    await screen.findByText("Dana");
    expect(goalRow("g1").current_amount).toBe(900000);
    expect(walletRow(BCA).balance).toBe(14500000 - 700000);
    expect(screen.getAllByText(/Rp 900\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("90%")).toBeDefined();
  });

  it("deposit errors are shown (invalid amount and API failure)", async () => {
    renderPage(<GoalsPage />);
    const card = (await screen.findByText("Dana Darurat 6 Bulan")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Setor/ }));
    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    fireEvent.change(amount, { target: { value: "0" } });
    submitFormOf(amount);
    await screen.findByText(/Nominal harus lebih besar dari 0/);

    fireEvent.change(amount, { target: { value: "10" } });
    fakeSupabase.failTable("goals", "goals offline");
    submitFormOf(amount);
    await screen.findByText("goals offline");
    expect(goalRow("g1").current_amount).toBe(18500000);
  });

  it("delete removes the goal; empty state when none are left", async () => {
    const confirmSpy = stubConfirm();
    fakeSupabase.tables.goals = fakeSupabase.tables.goals.slice(0, 1);
    renderPage(<GoalsPage />);
    fireEvent.click(await screen.findByLabelText(/Hapus Dana Darurat/));
    await screen.findByText(/Belum ada target tabungan/);
    expect(fakeSupabase.tables.goals).toHaveLength(0);
    expect(walletRow(BCA).goal_ids).not.toContain("g1");
    confirmSpy.restore();
  });
});
