import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import type { Transaction, Wallet } from "@/types";
import type { CategoryRule } from "@/features/categories/rules";
import { planBulkEdit, skipCounts, type BulkContext } from "../domain/bulk-plan";
import { applyBulkEdit } from "../query/bulk-edit";
import { createTransaction, fetchTransactions } from "../query/transactions";

// Synthetic data only.
const wallet = (id: string, currency = "IDR", goal_ids: string[] = []): Wallet =>
  ({ id, name: `W-${id}`, type: "BANK", balance: 0, currency, goal_ids }) as Wallet;
const tx = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  id,
  type: "EXPENSE",
  amount: 1000,
  category: "Misc",
  description: `row ${id}`,
  date: "2026-05-10",
  wallet_id: "a",
  wallet_name: "W-a",
  currency: "IDR",
  ...over,
});
const rule = (id: string, category: string, pattern: string, position: number): CategoryRule => ({
  id,
  categoryId: `c-${category}`,
  category,
  pattern,
  position,
});

const ctx = (transactions: Transaction[], over: Partial<BulkContext> = {}): BulkContext => ({
  transactions,
  wallets: [wallet("a"), wallet("b", "IDR", ["g1"]), wallet("usd", "USD")],
  rules: [rule("r1", "Transport", "taxi|ride", 0), rule("r2", "Food", "lunch", 1), rule("bad", "X", "(", 2)],
  ...over,
});

describe("bulk edit selector", () => {
  const rows = [
    tx("1", { description: "Taxi home", category: "Misc", date: "2026-05-01" }),
    tx("2", { description: "Lunch", category: "Food", date: "2026-05-20", wallet_id: "b" }),
    tx("3", { type: "INCOME", description: "Salary", category: "Pay", amount: 5000 }),
    tx("4", { type: "TRANSFER", description: "Top up", wallet_id: "a", to_wallet_id: "b" }),
  ];
  const ids = (sel: Parameters<typeof planBulkEdit>[1]) =>
    planBulkEdit(ctx(rows), sel, { kind: "delete" }).changes.map((c) => c.id);

  it("an empty selector picks nothing, never everything", () => {
    expect(() => planBulkEdit(ctx(rows), {}, { kind: "delete" })).toThrow("transactions.bulk.errors.emptySelector");
    expect(ids({ ids: [] })).toEqual([]);
  });

  it("filter {} is every row, over all dates", () => {
    expect(ids({ filter: {} })).toEqual(["1", "2", "3", "4"]);
  });

  it("filters by type, category, text, amount, dates and wallet (transfers count for their destination)", () => {
    expect(ids({ filter: { type: "INCOME" } })).toEqual(["3"]);
    expect(ids({ filter: { categories: ["Food"] } })).toEqual(["2"]);
    expect(ids({ filter: { q: "taxi" } })).toEqual(["1"]);
    expect(ids({ filter: { min: 2000 } })).toEqual(["3"]);
    expect(ids({ filter: {}, range: { from: "2026-05-15", to: null } })).toEqual(["2"]);
    expect(ids({ range: { from: "2026-05-15", to: null } })).toEqual(["2"]);
    expect(ids({ filter: { range: "custom", from: "2026-05-02", to: "2026-05-15" } })).toEqual(["3", "4"]);
    expect(ids({ filter: { wallets: ["b"] } })).toEqual(["2", "4"]);
  });

  it("relative ranges need today", () => {
    expect(() => ids({ filter: { range: "30d" } })).toThrow("transactions.bulk.errors.noToday");
    expect(planBulkEdit(ctx(rows, { today: "2026-05-25" }), { filter: { range: "7d" } }, { kind: "delete" }).selected).toBe(1);
  });

  it("ids and filter combine; ruleId keeps rows the rule's pattern matches", () => {
    expect(ids({ ids: ["1", "2", "3"], filter: { type: "EXPENSE" } })).toEqual(["1", "2"]);
    expect(ids({ filter: {}, ruleId: "r1" })).toEqual(["1"]);
    expect(() => ids({ filter: {}, ruleId: "missing" })).toThrow("transactions.bulk.errors.unknownRule");
    expect(() => ids({ filter: {}, ruleId: "bad" })).toThrow("transactions.bulk.errors.unknownRule");
  });
});

describe("bulk edit patches", () => {
  it("set category: before -> after, unchanged rows and transfers skipped", () => {
    const rows = [tx("1"), tx("2", { category: "Food" }), tx("3", { type: "TRANSFER", to_wallet_id: "b" })];
    const plan = planBulkEdit(ctx(rows), { filter: {} }, { kind: "set", category: " Food " });
    expect(plan.selected).toBe(3);
    expect(plan.changes.map((c) => [c.id, c.before.category, c.after?.category])).toEqual([["1", "Misc", "Food"]]);
    expect(plan.changes[0].params).toEqual({ id: "1", category: "Food" });
    expect(skipCounts(plan)).toEqual({ unchanged: 1, transfer: 1 });
  });

  it("set wallet: another currency is flagged, not attempted; a goal not linked to the new wallet is dropped", () => {
    const rows = [tx("1", { goal_id: "g9", goal_name: "Trip" }), tx("2", { currency: "USD", wallet_id: "usd" })];
    const goals = [{ id: "g9" }, { id: "g1" }] as any;
    const toB = planBulkEdit(ctx(rows, { goals }), { filter: {} }, { kind: "set", wallet_id: "b" });
    expect(toB.changes[0].params).toEqual({ id: "1", wallet_id: "b", goal_id: null });
    expect(toB.changes[0].after).toMatchObject({ wallet_id: "b", wallet_name: "W-b", goal_id: null });
    expect(toB.skipped).toEqual([{ tx: rows[1], reason: "walletCurrency" }]);
    expect(() => planBulkEdit(ctx(rows), { filter: {} }, { kind: "set", wallet_id: "nope" })).toThrow(
      "transactions.bulk.errors.unknownWallet",
    );
  });

  it("a goal that is not loaded stays linked on a wallet move", () => {
    const rows = [tx("1", { goal_id: "g9" })];
    for (const goals of [undefined, []]) {
      const plan = planBulkEdit(ctx(rows, { goals }), { ids: ["1"] }, { kind: "set", wallet_id: "b" });
      expect(plan.changes[0].params).toEqual({ id: "1", wallet_id: "b" });
    }
  });

  it("a row without a stored currency may move (the database lets it)", () => {
    const plan = planBulkEdit(ctx([tx("1", { currency: undefined })]), { ids: ["1"] }, { kind: "set", wallet_id: "usd" });
    expect(plan.changes).toHaveLength(1);
  });

  it("set type: expense -> income drops the goal; transfers skipped; only EXPENSE / INCOME", () => {
    const rows = [tx("1", { goal_id: "g1" }), tx("2", { type: "TRANSFER", to_wallet_id: "b" })];
    const plan = planBulkEdit(ctx(rows), { filter: {} }, { kind: "set", type: "INCOME" });
    expect(plan.changes[0].params).toEqual({ id: "1", type: "INCOME", goal_id: null });
    expect(plan.skipped[0].reason).toBe("transfer");
    expect(() => planBulkEdit(ctx(rows), { filter: {} }, { kind: "set", type: "TRANSFER" as any })).toThrow(
      "transactions.bulk.errors.invalidType",
    );
  });

  it("set date and description also apply to transfers", () => {
    const rows = [tx("1", { type: "TRANSFER", to_wallet_id: "b" })];
    const plan = planBulkEdit(ctx(rows), { ids: ["1"] }, { kind: "set", date: "2026-06-01", description: "Move" });
    expect(plan.changes[0].params).toEqual({ id: "1", date: "2026-06-01", description: "Move" });
  });

  it("refuses an empty or invalid patch", () => {
    const c = ctx([tx("1")]);
    const sel = { ids: ["1"] };
    expect(() => planBulkEdit(c, sel, { kind: "set" })).toThrow("transactions.bulk.errors.emptyPatch");
    expect(() => planBulkEdit(c, sel, { kind: "set", date: "2026-13-45" })).toThrow("transactions.bulk.errors.invalidDate");
    expect(() => planBulkEdit(c, sel, { kind: "set", category: " " })).toThrow("transactions.bulk.errors.invalidCategory");
    expect(() => planBulkEdit(c, sel, { kind: "set", description: "" })).toThrow("transactions.bulk.errors.invalidDescription");
  });

  it("applyRules: the winning rule picks the category; no match, same category and transfers skipped", () => {
    const rows = [
      tx("1", { description: "Taxi after lunch" }), // both rules match: r1 wins by position
      tx("2", { description: "Lunch", category: "Food" }),
      tx("3", { description: "Books" }),
      tx("4", { type: "TRANSFER", description: "taxi", to_wallet_id: "b" }),
      tx("5", { type: "INCOME", description: "ride refund" }),
    ];
    const plan = planBulkEdit(ctx(rows), { filter: {} }, { kind: "applyRules" });
    expect(plan.changes.map((c) => [c.id, c.after?.category])).toEqual([
      ["1", "Transport"],
      ["5", "Transport"],
    ]);
    expect(plan.skipped.map((s) => [s.tx.id, s.reason])).toEqual([
      ["2", "unchanged"],
      ["3", "noRule"],
      ["4", "transfer"],
    ]);
  });

  it("delete covers every selected row, transfers included", () => {
    const rows = [tx("1"), tx("2", { type: "TRANSFER", to_wallet_id: "b" })];
    const plan = planBulkEdit(ctx(rows), { filter: {} }, { kind: "delete" });
    expect(plan.changes.map((c) => [c.id, c.after, c.params])).toEqual([
      ["1", null, null],
      ["2", null, null],
    ]);
  });
});

// Against the in-memory database: balances and budgets move as for single edits.
const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";
const balance = (id: string) => Number(fakeSupabase.tables.wallets.find((w) => w.id === id)!.balance);
const spent = (id: string) => Number(fakeSupabase.tables.budgets.find((b) => b.id === id)!.spent_amount);
const dbWallets = () => fakeSupabase.tables.wallets as unknown as Wallet[];

function seedBudget(category: string, period = "2026-11") {
  const row = { id: `b-${category}`, category, target_amount: 1_000_000, spent_amount: 0, period, color: null };
  fakeSupabase.tables.budgets.push(row);
  fakeSupabase.tables.categories.push({ id: `c-${category}`, name: category });
  fakeSupabase.tables.budget_categories.push({ budget_id: row.id, category_id: `c-${category}` });
  return row;
}

async function seedRows(n: number) {
  const made: Transaction[] = [];
  for (let i = 0; i < n; i++) {
    made.push(
      await createTransaction({ type: "EXPENSE", amount: 100 * (i + 1), category: "Snacks", description: `bulk ${i}`, wallet_id: BCA, date: "2026-11-10" }),
    );
  }
  return made;
}

describe("applyBulkEdit", () => {
  it("moves rows to another wallet and recategorises budgets, through updateTransaction", async () => {
    const budget = seedBudget("Groceries");
    const made = await seedRows(2);
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);
    const plan = planBulkEdit(
      { transactions: await fetchTransactions(), wallets: dbWallets() },
      { ids: made.map((t) => t.id) },
      { kind: "set", wallet_id: MANDIRI, category: "Groceries" },
    );
    const progress: number[] = [];
    const result = await applyBulkEdit(plan, (done) => progress.push(done));
    expect(result.error).toBeUndefined();
    expect([...result.applied].sort()).toEqual(made.map((t) => t.id).sort());
    expect(progress).toEqual([1, 2]);
    expect(balance(BCA)).toBe(bca + 300);
    expect(balance(MANDIRI)).toBe(mandiri - 300);
    expect(spent(budget.id)).toBe(300);
  });

  it("all-or-nothing: a failing update puts the earlier rows back", async () => {
    const made = await seedRows(3);
    const bca = balance(BCA);
    const plan = planBulkEdit(
      { transactions: await fetchTransactions(), wallets: dbWallets() },
      { ids: made.map((t) => t.id) },
      { kind: "set", wallet_id: MANDIRI },
    );
    // The third row disappears before it is reached.
    fakeSupabase.tables.transactions = fakeSupabase.tables.transactions.filter((r) => r.id !== plan.changes[2].id);
    const result = await applyBulkEdit(plan);
    expect(result.applied).toEqual([]);
    expect(result.error?.id).toBe(plan.changes[2].id);
    expect(result.rollbackFailed).toEqual([]);
    const after = await fetchTransactions();
    expect(after.filter((t) => made.some((m) => m.id === t.id)).map((t) => t.wallet_id)).toEqual([BCA, BCA]);
    expect(balance(BCA)).toBe(bca);
  });

  it("deletes stop at the first failure and report what was deleted", async () => {
    const made = await seedRows(3);
    const plan = planBulkEdit(
      { transactions: await fetchTransactions(), wallets: dbWallets() },
      { ids: made.map((t) => t.id) },
      { kind: "delete" },
    );
    const result = await applyBulkEdit(plan, (done) => {
      if (done === 1) fakeSupabase.failTable("transactions", "network down");
    });
    expect(result.applied).toEqual([plan.changes[0].id]);
    expect(result.error).toEqual({ id: plan.changes[1].id, message: "network down" });
  });
});
