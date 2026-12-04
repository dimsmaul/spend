// The app side of multi-currency against the in-memory Supabase. The database trigger that fills
// base_amount is stood in for by a wrapper (the real one is checked by supabase/multi-currency-check.sql).
// Made-up wallets, rates and amounts only.
import { describe, expect, it, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import { fakeSupabase } from "@/test/fakeSupabase";
import { transferBetweenWallets } from "@/features/wallets/query/wallets";
import { createTransaction, deleteTransaction, updateTransaction } from "@/features/transactions/query/transactions";
import { fetchBudgets } from "@/features/budgets/query/budgets";
import { recordDebtPayment } from "@/features/debts/query/debts";

const BCA = "11111111-1111-1111-1111-111111111111";
const USD = "99999999-0000-0000-0000-000000000001";
const RATE = 16000;

const wallet = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const addUsdWallet = (balance = 100) =>
  fakeSupabase.tables.wallets.push({
    id: USD, name: "Dollar account", type: "BANK", balance, currency: "USD", icon: "Landmark",
    account_number: null, goal_ids: [], is_archived: false, created_at: "2026-01-02T00:00:00Z",
  });

/** Like the transactions_fx trigger for one USD wallet at a fixed rate. */
function withTrigger() {
  const original = fakeSupabase.from;
  spyOn(supabase, "from").mockImplementation(((table: string) => {
    const q = original(table);
    if (table !== "transactions") return q;
    const rated = (p: any) => {
      const row = Array.isArray(p) ? p[0] : p;
      const rate = row.wallet_id === USD ? RATE : 1;
      return "amount" in row ? { ...row, base_amount: row.amount * rate, currency: rate === 1 ? "IDR" : "USD" } : row;
    };
    const insert = q.insert;
    const update = q.update;
    q.insert = (p: any) => insert(rated(p));
    // ponytail: every update in these tests is on the USD row
    q.update = (p: any) => update("amount" in p ? { ...p, base_amount: p.amount * RATE } : p);
    return q;
  }) as any);
}

function seedBudget(category: string, period = "2026-11") {
  const row = { id: `b-${category}`, category, target_amount: 10_000_000, spent_amount: 0, period, color: null };
  fakeSupabase.tables.budgets.push(row);
  fakeSupabase.tables.categories.push({ id: `c-${category}`, name: category });
  fakeSupabase.tables.budget_categories.push({ budget_id: row.id, category_id: `c-${category}` });
  return () => Number(fakeSupabase.tables.budgets.find((b) => b.id === row.id)!.spent_amount);
}

describe("transfers between currencies", () => {
  it("credits the received amount and keeps it on the row", async () => {
    addUsdWallet(0);
    const before = wallet(BCA).balance;
    await transferBetweenWallets({ fromWalletId: BCA, toWalletId: USD, amount: 161000, toAmount: 10, adminFee: 2500 });
    expect(wallet(BCA).balance).toBe(before - 163500);
    expect(wallet(USD).balance).toBe(10);
    const row = fakeSupabase.tables.transactions.find((t) => t.type === "TRANSFER")!;
    expect([row.amount, row.to_amount, row.admin_fee]).toEqual([161000, 10, 2500]);
  });

  it("moves no balance when the database refuses the row", async () => {
    addUsdWallet(0);
    const before = wallet(BCA).balance;
    fakeSupabase.failTable("transactions", "transactions.errors.toAmountRequired");
    await expect(transferBetweenWallets({ fromWalletId: BCA, toWalletId: USD, amount: 161000 })).rejects.toThrow(
      "transactions.errors.toAmountRequired",
    );
    expect(wallet(BCA).balance).toBe(before);
    expect(wallet(USD).balance).toBe(0);
  });

  it("refuses a received amount that is not positive", async () => {
    addUsdWallet(0);
    await expect(
      transferBetweenWallets({ fromWalletId: BCA, toWalletId: USD, amount: 1, toAmount: 0 }),
    ).rejects.toThrow("wallets.errors.invalidAmount");
  });
});

describe("a transaction in a USD wallet", () => {
  it("moves the wallet by the amount and budgets and goals by the base amount", async () => {
    addUsdWallet(100);
    const spent = seedBudget("Travel");
    fakeSupabase.tables.goals.push({ id: "g-trip", name: "Trip", target_amount: 1_000_000, current_amount: 0 });
    withTrigger();

    const tx = await createTransaction({
      type: "EXPENSE", amount: 10, category: "Travel", description: "x", wallet_id: USD, date: "2026-11-10", goal_id: "g-trip",
    });
    expect(wallet(USD).balance).toBe(90);
    expect(spent()).toBe(160000);
    expect(fakeSupabase.tables.goals.find((g) => g.id === "g-trip")!.current_amount).toBe(160000);
    expect(tx.base_amount).toBe(160000);

    await updateTransaction({ id: tx.id, amount: 20 });
    expect(wallet(USD).balance).toBe(80);
    expect(spent()).toBe(320000);
    expect(fakeSupabase.tables.goals.find((g) => g.id === "g-trip")!.current_amount).toBe(320000);

    await deleteTransaction(tx.id);
    expect(wallet(USD).balance).toBe(100);
    expect(spent()).toBe(0);
    expect(fakeSupabase.tables.goals.find((g) => g.id === "g-trip")!.current_amount).toBe(0);
  });

  it("counts in a budget by its base amount when read back", async () => {
    seedBudget("Travel");
    fakeSupabase.tables.transactions.push(
      { id: "t-usd", type: "EXPENSE", amount: 10, base_amount: 160000, currency: "USD", category: "Travel", date: "2026-11-10", wallet_id: USD },
      { id: "t-idr", type: "EXPENSE", amount: 5000, category: "Travel", date: "2026-11-11", wallet_id: BCA },
    );
    const [budget] = await fetchBudgets("2026-11");
    expect(budget.spent_amount).toBe(165000);
  });
});

describe("debts", () => {
  it("cannot be paid from a wallet in another currency yet", async () => {
    addUsdWallet(100);
    fakeSupabase.tables.debts.push({
      id: "d-fx-check", person_name: "Someone", type: "PAYABLE", amount: 50000, remaining_amount: 50000, status: "UNPAID", wallet_id: null,
    });
    await expect(recordDebtPayment({ debtId: "d-fx-check", amount: 1000, walletId: USD })).rejects.toThrow("debts.errors.foreignWallet");
    expect(fakeSupabase.tables.debts.find((d) => d.id === "d-fx-check")!.remaining_amount).toBe(50000);
    expect(wallet(USD).balance).toBe(100);
  });
});
