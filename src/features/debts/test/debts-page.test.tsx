import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { DebtsPage } from "../view/debts-page";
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

describe("B. DebtsPage", () => {
  it("empty state when there are no debts", async () => {
    fakeSupabase.tables.debts = [];
    renderPage(<DebtsPage />);
    await screen.findByText(/Tidak ada catatan utang/i);
  });

  it("'Lunasi' settles a RECEIVABLE fully: status PAID, wallet goes up", async () => {
    renderPage(<DebtsPage />);
    const card = (await screen.findByText("Budi Santoso")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Lunasi" }));

    await waitFor(() => expect(fakeSupabase.tables.debts.find((d) => d.id === "d1")!.status).toBe("PAID"));
    expect(walletRow(BCA).balance).toBe(14500000 + 500000);
  });

  it("partial installment from the dialog: PARTIALLY_PAID, PAYABLE pays out of the wallet", async () => {
    renderPage(<DebtsPage />);
    const card = (await screen.findByText("Cicilan Laptop")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Bayar \/ Cicil/ }));

    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    fireEvent.change(amount, { target: { value: "500000" } });
    submitFormOf(amount);

    await waitFor(() => expect(fakeSupabase.tables.debts.find((d) => d.id === "d2")!.remaining_amount).toBe(1000000));
    expect(fakeSupabase.tables.debts.find((d) => d.id === "d2")!.status).toBe("PARTIALLY_PAID");
    expect(walletRow(BCA).balance).toBe(14500000 - 500000);
  });

  it("overpayment shows an error and changes nothing", async () => {
    renderPage(<DebtsPage />);
    const card = (await screen.findByText("Cicilan Laptop")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Bayar \/ Cicil/ }));
    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    fireEvent.change(amount, { target: { value: "9999999" } });
    submitFormOf(amount);
    await screen.findByText(/melebihi sisa/i);
    expect(fakeSupabase.tables.debts.find((d) => d.id === "d2")!.remaining_amount).toBe(1500000);
  });

  it("create works with a real wallet; Enter (form submit) creates the record", async () => {
    renderPage(<DebtsPage />);
    await screen.findByText("Budi Santoso");
    fireEvent.click(screen.getByRole("button", { name: /Catat Utang \/ Piutang/ }));
    const name = await screen.findByPlaceholderText(/Misal: Andi/);
    fireEvent.change(name, { target: { value: "Siti" } });
    fireEvent.change(screen.getByPlaceholderText(/Contoh: 1000000/), { target: { value: "250000" } });
    submitFormOf(name);

    await waitFor(() => expect(fakeSupabase.tables.debts.some((d) => d.person_name === "Siti")).toBe(true));
    const row = fakeSupabase.tables.debts.find((d) => d.person_name === "Siti")!;
    expect(row.wallet_id).toBe(BCA);
    expect(row.remaining_amount).toBe(250000);
    await screen.findByText("Siti");
  });

  it("create errors are shown to the user (wallet FK failure)", async () => {
    renderPage(<DebtsPage />);
    await screen.findByText("Budi Santoso");
    fireEvent.click(screen.getByRole("button", { name: /Catat Utang \/ Piutang/ }));
    const name = await screen.findByPlaceholderText(/Misal: Andi/);
    fireEvent.change(name, { target: { value: "Gagal" } });
    fireEvent.change(screen.getByPlaceholderText(/Contoh: 1000000/), { target: { value: "100" } });
    fakeSupabase.failTable("debts", 'insert or update on table "debts" violates foreign key constraint');
    submitFormOf(name);
    await screen.findByText(/violates foreign key constraint/);
  });

  it("a debt with amount 0 renders 0% without NaN", async () => {
    fakeSupabase.tables.debts = [
      { id: "z", type: "PAYABLE", person_name: "Nol", amount: 0, remaining_amount: 0, due_date: "2026-12-01", status: "PAID", wallet_id: BCA, notes: null },
    ];
    renderPage(<DebtsPage />);
    await screen.findByText("Nol");
    expect(document.body.textContent).not.toContain("NaN");
  });

  it("delete removes the record after confirmation", async () => {
    const confirmSpy = stubConfirm();
    renderPage(<DebtsPage />);
    await screen.findByText("Budi Santoso");
    fireEvent.click(screen.getByLabelText("Hapus Budi Santoso"));
    await waitFor(() => expect(fakeSupabase.tables.debts.some((d) => d.id === "d1")).toBe(false));
    confirmSpy.restore();
  });
});
