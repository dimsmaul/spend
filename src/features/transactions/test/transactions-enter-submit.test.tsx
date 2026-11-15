import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "../view/transactions-page";
import * as txQueries from "../query/queries";
import { I18nProvider, useI18n } from "@/i18n";
import * as transactionsApi from "../query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";
import * as goalsApi from "@/features/goals/query/goals";

const WALLETS: any[] = [
  { id: "w1", name: "BCA", type: "BANK", balance: 1000000, currency: "IDR", goal_ids: [] },
];
const TXS: any[] = [
  {
    id: "tx-1",
    type: "EXPENSE",
    amount: 50000,
    category: "Kuliner",
    description: "Kopi",
    date: "2026-11-08",
    wallet_id: "w1",
    wallet_name: "BCA",
    goal_id: null,
    goal_name: null,
  },
];

function LocaleToggle() {
  const { setLocale } = useI18n();
  return <button data-testid="to-en" onClick={() => setLocale("en")} />;
}

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/transactions"]}>
        <I18nProvider initialLocale="id">
          <LocaleToggle />
          <TransactionsPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("TransactionsPage: Enter-to-submit + i18n", () => {
  let createSpy: any;
  let updateSpy: any;

  beforeEach(() => {
    cleanup();
    (walletQueries.useWallets as any)?.mockRestore?.();
    (txQueries.useTransactions as any)?.mockRestore?.();
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(JSON.parse(JSON.stringify(WALLETS)));
    spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);
    spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(JSON.parse(JSON.stringify(TXS)));
    createSpy = spyOn(transactionsApi, "createTransaction").mockImplementation(async (p: any) => ({
      id: "new",
      ...p,
      wallet_name: "BCA",
      goal_name: null,
    }));
    updateSpy = spyOn(transactionsApi, "updateTransaction").mockImplementation(
      async (p: any) => ({ ...TXS[0], ...p }) as any
    );
  });

  it("manual dialog: submitting the form creates the transaction", async () => {
    setup();
    fireEvent.click(screen.getByText("Catat Manual"));
    fireEvent.change(await screen.findByPlaceholderText("Contoh: 50000"), { target: { value: "25000" } });
    fireEvent.change(screen.getByPlaceholderText("Misal: Makan Siang Nasi Padang"), {
      target: { value: "Bakso" },
    });
    const form = screen.getByText("Simpan Transaksi").closest("form")!;
    expect(form).not.toBeNull();
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
  });

  it("manual dialog: submitting repeatedly while the save is in flight creates only ONE transaction", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    createSpy.mockImplementation(async (p: any) => {
      await gate;
      return { id: "new", ...p, wallet_name: "BCA", goal_name: null };
    });
    setup();
    fireEvent.click(screen.getByText("Catat Manual"));
    fireEvent.change(await screen.findByPlaceholderText("Contoh: 50000"), { target: { value: "25000" } });
    fireEvent.change(screen.getByPlaceholderText("Misal: Makan Siang Nasi Padang"), {
      target: { value: "Bakso" },
    });
    const form = screen.getByText("Simpan Transaksi").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
    release();
    // compare to null as a boolean: a failed toBeNull() on a DOM node makes Bun pretty-print the whole tree and segfault
    await waitFor(() => expect(screen.queryByText("Simpan Transaksi") === null).toBe(true));
    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  it("edit dialog: save button is inside form; submit runs update", async () => {
    setup();
    fireEvent.click(await screen.findByTestId("tx-row-tx-1"));
    const saveBtn = await screen.findByTestId("save-edit-tx-btn");
    const form = saveBtn.closest("form")!;
    expect(form).not.toBeNull();
    expect(saveBtn.getAttribute("type")).toBe("submit");
    fireEvent.submit(form);
    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
  });

  it("switching locale updates text without reload", async () => {
    setup();
    expect(await screen.findByText("Catatan Transaksi")).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(await screen.findByText("Transaction Log")).toBeTruthy();
    expect(screen.queryByText("Catatan Transaksi")).toBeNull();
  });
});
