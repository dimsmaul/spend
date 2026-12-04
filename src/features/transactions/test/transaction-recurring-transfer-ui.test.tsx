import { describe, it, expect, afterEach, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { TransactionsPage } from "../view/transactions-page";
import { fakeSupabase } from "@/test/fakeSupabase";
import { todayLocal } from "@/features/recurring/query/recurring";

// Real hooks + real API code against the shared in-memory fake Supabase (see src/test/setup.ts).
const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";
const EXPENSE_ID = "1"; // seeded: Makan Siang & Es Kopi, 65.000, BCA
const bal = (id: string) => Number(fakeSupabase.tables.wallets.find((w) => w.id === id)!.balance);
const row = (id: string) => fakeSupabase.tables.transactions.find((t) => t.id === id)!;

function renderPage() {
  window.localStorage.setItem("spend_locale", "en");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <TransactionsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

async function openMenuItem(txId: string, item: "recurring" | "convert") {
  fireEvent.click(await screen.findByTestId(`tx-actions-${txId}`));
  fireEvent.click(await screen.findByTestId(`tx-${item}-${txId}`));
}

async function pickWallet(label: RegExp, optionName: RegExp) {
  fireEvent.click(await screen.findByRole("combobox", { name: label }));
  const option = await screen.findByRole("option", { name: optionName });
  fireEvent.keyDown(option, { key: "Enter" });
}

describe("transactions page: make recurring / convert to transfer", () => {
  beforeEach(() => cleanup());
  afterEach(() => cleanup());

  it("Make recurring opens the recurring form pre-filled and saves a rule through the existing create flow", async () => {
    renderPage();
    await openMenuItem(EXPENSE_ID, "recurring");

    expect(((await screen.findByLabelText("Expense Name")) as HTMLInputElement).value).toBe("Makan Siang & Es Kopi");
    expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("65000");

    const before = fakeSupabase.tables.recurring_rules.length;
    fireEvent.submit(document.getElementById("recurring-form")!);

    await waitFor(() => expect(fakeSupabase.tables.recurring_rules.length).toBe(before + 1));
    const rule = fakeSupabase.tables.recurring_rules[fakeSupabase.tables.recurring_rules.length - 1];
    expect(rule).toMatchObject({ name: "Makan Siang & Es Kopi", amount: 65000, type: "EXPENSE", category: "Kuliner", wallet_id: BCA });
    // the original already counts as the first occurrence: the rule starts in the future, not on 2026-11-08
    expect(String(rule.next_due_date) > todayLocal()).toBe(true);
    expect(row(EXPENSE_ID).type).toBe("EXPENSE"); // the transaction itself is untouched
  });

  it("Make recurring is also reachable from the edit dialog", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId(`tx-row-${EXPENSE_ID}`));
    fireEvent.click(await screen.findByTestId("make-recurring-btn"));
    expect(((await screen.findByLabelText("Expense Name")) as HTMLInputElement).value).toBe("Makan Siang & Es Kopi");
  });

  it("Convert to transfer keeps the source debit, credits the destination and leaves a transfer row", async () => {
    renderPage();
    const bca = bal(BCA);
    const mandiri = bal(MANDIRI);

    await openMenuItem(EXPENSE_ID, "convert");
    await pickWallet(/money went to/i, /Mandiri/);
    fireEvent.click(await screen.findByTestId("convert-transfer-submit"));

    await waitFor(() => expect(row(EXPENSE_ID).type).toBe("TRANSFER"));
    expect(row(EXPENSE_ID).to_wallet_id).toBe(MANDIRI);
    expect(bal(BCA)).toBe(bca);
    expect(bal(MANDIRI)).toBe(mandiri + 65000);
  });

  it("a transfer row opens a summary (no save button) and can be turned back into an expense", async () => {
    renderPage();
    const bca = bal(BCA);
    const mandiri = bal(MANDIRI);
    await openMenuItem(EXPENSE_ID, "convert");
    await pickWallet(/money went to/i, /Mandiri/);
    fireEvent.click(await screen.findByTestId("convert-transfer-submit"));
    await waitFor(() => expect(row(EXPENSE_ID).type).toBe("TRANSFER"));

    fireEvent.click(await screen.findByTestId(`tx-row-${EXPENSE_ID}`));
    expect(await screen.findByTestId("edit-transfer-summary")).toBeDefined();
    expect(screen.queryByTestId("save-edit-tx-btn") === null).toBe(true);

    fireEvent.click(screen.getByTestId("revert-expense-btn"));
    await waitFor(() => expect(row(EXPENSE_ID).type).toBe("EXPENSE"));
    expect(bal(BCA)).toBe(bca);
    expect(bal(MANDIRI)).toBe(mandiri);
  });

  it("merging a matching income in the other wallet leaves one transfer and no balance change", async () => {
    fakeSupabase.tables.transactions.push({
      id: "mirror",
      type: "INCOME",
      amount: 65000,
      category: "Lainnya",
      description: "Masuk dari BCA",
      date: "2026-11-09",
      wallet_id: MANDIRI,
      goal_id: null,
      receipt_url: null,
      created_at: "2026-11-09T00:00:00.000Z",
    });
    renderPage();
    const bca = bal(BCA);
    const mandiri = bal(MANDIRI);

    await openMenuItem(EXPENSE_ID, "convert");
    await pickWallet(/money went to/i, /Mandiri/);
    const match = await screen.findByLabelText(/Masuk dari BCA/);
    fireEvent.click(match);
    fireEvent.click(await screen.findByTestId("convert-transfer-submit"));

    await waitFor(() => expect(row(EXPENSE_ID).type).toBe("TRANSFER"));
    expect(fakeSupabase.tables.transactions.some((t) => t.id === "mirror")).toBe(false);
    expect(bal(BCA)).toBe(bca);
    expect(bal(MANDIRI)).toBe(mandiri);
  });
  it("both apply to one transaction: convert to a transfer, then make that transfer recurring", async () => {
    renderPage();
    await openMenuItem(EXPENSE_ID, "convert");
    await pickWallet(/money went to/i, /Mandiri/);
    fireEvent.click(await screen.findByTestId("convert-transfer-submit"));
    await waitFor(() => expect(row(EXPENSE_ID).type).toBe("TRANSFER"));

    fireEvent.click(await screen.findByTestId(`tx-row-${EXPENSE_ID}`));
    fireEvent.click(await screen.findByTestId("make-recurring-btn"));

    // the form comes up as a Transfer with the destination wallet filled in
    expect((await screen.findByRole("button", { name: "Transfer" })).className).toContain("bg-primary");
    expect((await screen.findByRole("combobox", { name: /Destination Wallet/i })).textContent).toContain("Mandiri");

    const before = fakeSupabase.tables.recurring_rules.length;
    fireEvent.submit(document.getElementById("recurring-form")!);
    await waitFor(() => expect(fakeSupabase.tables.recurring_rules.length).toBe(before + 1));
    const rule = fakeSupabase.tables.recurring_rules[fakeSupabase.tables.recurring_rules.length - 1];
    expect(rule).toMatchObject({ type: "TRANSFER", wallet_id: BCA, to_wallet_id: MANDIRI, amount: 65000 });
  });
});
