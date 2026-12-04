import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { TransactionsPage } from "../view/transactions-page";
import { fakeSupabase } from "@/test/fakeSupabase";
import { supabase } from "@/lib/supabase";
import { deleteTransaction, updateTransaction } from "../query/transactions";

// Real hooks + API against the in-memory fake Supabase (synthetic seed data).
const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";
const CASH = "44444444-4444-4444-4444-444444444444";
const bal = (id: string) => Number(fakeSupabase.tables.wallets.find((w) => w.id === id)!.balance);
const row = (id: string) => fakeSupabase.tables.transactions.find((t) => t.id === id);

/**
 * Stand-in for the bulk_edit_transactions database function (supabase/bulk-edit.sql, proved by
 * bulk-edit-check.sql): applies each change with the app's own single-row functions, so the
 * in-memory balances move the same way.
 */
let rpcCalls = 0;
function fakeBulkRpc() {
  rpcCalls = 0;
  spyOn(supabase, "rpc").mockImplementation((async (fn: string, args: any) => {
    rpcCalls += 1;
    if (fn !== "bulk_edit_transactions") throw new Error(`unexpected rpc ${fn}`);
    for (const c of args.p_changes) {
      if (c.op === "delete") await deleteTransaction(c.id);
      else await updateTransaction({ id: c.id, ...c.set });
    }
    return { data: args.p_changes.length, error: null };
  }) as any);
}

function renderPage(url = "/transactions") {
  window.localStorage.setItem("spend_locale", "en");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter initialEntries={[url]}>
          <TransactionsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

/**
 * Waits for the database side of an apply by polling, not with waitFor: waitFor's MutationObserver,
 * watching while the dialog closes, can stall happy-dom for a minute or more.
 */
async function until(check: () => boolean) {
  const end = Date.now() + 4000;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
}

async function startSelecting() {
  fireEvent.click(await screen.findByTestId("bulk-select"));
  return screen.findByTestId("bulk-bar");
}

async function pick(label: RegExp, optionName: RegExp) {
  fireEvent.click(await screen.findByRole("combobox", { name: label }));
  fireEvent.keyDown(await screen.findByRole("option", { name: optionName }), { key: "Enter" });
}

describe("transactions page: bulk edit", () => {
  beforeEach(() => {
    cleanup();
    fakeBulkRpc();
  });
  afterEach(() => cleanup());

  it("ticked rows move to another wallet after a preview, through the normal balance updates", async () => {
    renderPage();
    await startSelecting();
    fireEvent.click(await screen.findByTestId("tx-select-1")); // expense 65.000, BCA
    fireEvent.click(await screen.findByTestId("tx-row-4")); // in select mode a row click ticks it (expense 150.000, cash)
    expect(screen.queryByText("Edit Transaction", { selector: "h2" })).toBeNull();
    expect(screen.getByText("2 selected")).toBeTruthy();

    const bca = bal(BCA);
    const cash = bal(CASH);
    const mandiri = bal(MANDIRI);
    fireEvent.click(screen.getByRole("button", { name: /^Wallet$/ }));
    await pick(/select wallet/i, /Mandiri/);
    expect((await screen.findByTestId("bulk-preview")).textContent).toContain("2 will change.");
    fireEvent.click(screen.getByTestId("bulk-apply"));

    await until(() => row("1")!.wallet_id === MANDIRI);
    expect(row("4")!.wallet_id).toBe(MANDIRI);
    expect(bal(BCA)).toBe(bca + 65_000);
    expect(bal(CASH)).toBe(cash + 150_000);
    expect(bal(MANDIRI)).toBe(mandiri - 215_000);
    await until(() => !screen.queryByTestId("bulk-edit-dialog"));
  });

  it("select all covers only what the filters show; delete confirms with the count", async () => {
    renderPage("/transactions?type=INCOME");
    await startSelecting();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Select all shown (1)" }));
    expect(screen.getByText("1 selected")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    expect((await screen.findByTestId("bulk-preview")).textContent).toContain("1 will be deleted.");
    fireEvent.click(screen.getByTestId("bulk-apply"));

    await until(() => row("3") === undefined);
    expect(fakeSupabase.tables.transactions.map((t) => t.id).sort()).toEqual(["1", "2", "4"]);
  });

  it("a category change shows skipped transfers and unchanged rows before applying", async () => {
    fakeSupabase.tables.transactions.push({
      id: "t1", type: "TRANSFER", amount: 10_000, category: "Transfer", description: "Move savings", date: "2026-11-09",
      wallet_id: BCA, to_wallet_id: MANDIRI, admin_fee: 0, goal_id: null, receipt_url: null, created_at: "2026-11-09T00:00:00Z",
    });
    renderPage();
    await startSelecting();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Select all shown (5)" }));
    fireEvent.click(screen.getByRole("button", { name: /^Category$/ }));
    await pick(/select category/i, /^Kuliner$/);

    const preview = (await screen.findByTestId("bulk-preview")).textContent ?? "";
    expect(preview).toContain("3 will change.");
    expect(preview).toContain("1 transfers skipped");
    expect(preview).toContain("1 skipped: already set.");
    fireEvent.click(screen.getByTestId("bulk-apply"));
    await until(() => row("4")!.category === "Kuliner");
    expect(row("t1")!.category).toBe("Transfer");
  });

  it("apply rules re-categorises by the user's rules; change date sets the picked date", async () => {
    fakeSupabase.tables.categories.push({ id: "c-fuel", name: "Fuel" });
    fakeSupabase.tables.category_rules.push({ id: "r-fuel", category_id: "c-fuel", pattern: "bensin", position: 1 });
    renderPage();
    await startSelecting();
    fireEvent.click(await screen.findByTestId("tx-select-4")); // "Bensin Mobil"
    fireEvent.click(await screen.findByTestId("tx-select-1")); // no rule matches
    fireEvent.click(screen.getByRole("button", { name: /^Apply rules$/ }));
    const preview = (await screen.findByTestId("bulk-preview")).textContent ?? "";
    expect(preview).toContain("1 will change.");
    expect(preview).toContain("1 skipped: no category rule matches.");
    fireEvent.click(screen.getByTestId("bulk-apply"));
    await until(() => row("4")!.category === "Fuel");
    expect(row("1")!.category).toBe("Kuliner");

    await until(() => !screen.queryByTestId("bulk-edit-dialog"));
    fireEvent.click(await screen.findByTestId("tx-select-1"));
    fireEvent.click(screen.getByRole("button", { name: /^Date$/ }));
    fireEvent.change(await screen.findByPlaceholderText("Pick a date"), { target: { value: "2026-11-02" } });
    expect((await screen.findByTestId("bulk-preview")).textContent).toContain("1 will change.");
    fireEvent.click(screen.getByTestId("bulk-apply"));
    await until(() => row("1")!.date === "2026-11-02");
  });

  it("convert to transfer: previews converts and merges, then sends one database call", async () => {
    // An income in Mandiri matching the BCA expense (same amount, next day): the other half.
    fakeSupabase.tables.transactions.push({
      id: "m1", type: "INCOME", amount: 65_000, category: "Transfer", description: "Incoming", date: "2026-11-09",
      wallet_id: MANDIRI, goal_id: null, receipt_url: null, created_at: "2026-11-09T00:00:00Z",
    });
    renderPage();
    await startSelecting();
    fireEvent.click(await screen.findByTestId("tx-select-1")); // expense 65.000, BCA: merged with m1
    fireEvent.click(await screen.findByTestId("tx-select-4")); // expense 150.000, cash: plain convert
    const bca = bal(BCA);
    const cash = bal(CASH);
    const mandiri = bal(MANDIRI);
    fireEvent.click(screen.getByRole("button", { name: /^To transfer$/ }));
    await pick(/select wallet/i, /Mandiri/);
    expect((await screen.findByTestId("bulk-preview")).textContent).toContain(
      "1 will become transfers, 1 will be merged with their other half.",
    );
    fireEvent.click(screen.getByTestId("bulk-apply"));

    await until(() => row("m1") === undefined);
    expect(rpcCalls).toBe(1);
    expect(row("1")).toMatchObject({ type: "TRANSFER", wallet_id: BCA, to_wallet_id: MANDIRI });
    expect(row("4")).toMatchObject({ type: "TRANSFER", wallet_id: CASH, to_wallet_id: MANDIRI });
    expect(bal(BCA)).toBe(bca); // the merge moves nothing
    expect(bal(CASH)).toBe(cash);
    expect(bal(MANDIRI)).toBe(mandiri - 65_000 + 65_000 + 150_000);
  });

  it("a refused call keeps the selection and shows the reason", async () => {
    spyOn(supabase, "rpc").mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function", details: null },
    } as any);
    renderPage();
    await startSelecting();
    fireEvent.click(await screen.findByTestId("tx-select-1"));
    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    await screen.findByTestId("bulk-preview");
    fireEvent.click(screen.getByTestId("bulk-apply"));
    expect((await screen.findByRole("alert")).textContent).toContain("not set up on the server yet");
    expect(row("1")).toBeTruthy();
    expect(screen.getByText("1 selected")).toBeTruthy();
  });
});
