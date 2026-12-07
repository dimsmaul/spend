import { describe, it, expect, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import type { Transaction, Wallet } from "@/types";
import type { CategoryRule } from "@/features/categories/rules";
import { planBulkEdit, skipCounts, type BulkContext } from "../domain/bulk-plan";
import { applyBulkEdit } from "../query/bulk-edit";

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

describe("bulk convert to transfer (planner)", () => {
  // Wallet "b" is the other side. Synthetic rows only.
  const plan = (rows: Transaction[], selected = rows.map((r) => r.id), over: Partial<BulkContext> = {}) =>
    planBulkEdit(ctx(rows, over), { ids: selected }, { kind: "toTransfer", wallet_id: "b", admin_fee: 2500 });
  const summary = (p: ReturnType<typeof plan>) => ({
    changes: p.changes.map((c) => [c.id, c.params ? `${c.params.wallet_id}->${c.params.to_wallet_id} fee ${c.params.admin_fee}` : "delete", c.mergedWith ?? c.mergedInto ?? ""]),
    skipped: p.skipped.map((s) => [s.tx.id, s.reason]),
  });

  it("no match: a plain convert with the fee; an expense pays into b, an income comes from b; goals drop", () => {
    const rows = [tx("e", { goal_id: "g1" }), tx("i", { type: "INCOME", amount: 700 })];
    const p = plan(rows);
    expect(summary(p).changes).toEqual([
      ["e", "a->b fee 2500", ""],
      ["i", "b->a fee 2500", ""],
    ]);
    expect(p.changes[0].params).toMatchObject({ type: "TRANSFER", goal_id: null });
    expect(p.changes[0].after).toMatchObject({ type: "TRANSFER", to_wallet_id: "b", goal_id: null });
  });

  it("a match in b within 3 days is merged: the expense becomes the transfer (fee 0), the income is deleted", () => {
    const rows = [
      tx("e", { date: "2026-05-10" }),
      tx("m", { type: "INCOME", wallet_id: "b", date: "2026-05-12" }), // not selected
      tx("far", { type: "INCOME", wallet_id: "b", date: "2026-05-20" }), // too far
    ];
    expect(summary(plan(rows, ["e"])).changes).toEqual([
      ["e", "a->b fee 0", "m"],
      ["m", "delete", "e"],
    ]);
  });

  it("an income whose match is an expense in b: that expense becomes the transfer, the income goes", () => {
    const rows = [tx("i", { type: "INCOME" }), tx("m", { wallet_id: "b" })];
    expect(summary(plan(rows, ["i"])).changes).toEqual([
      ["m", "b->a fee 0", "i"],
      ["i", "delete", "m"],
    ]);
  });

  it("two possible matches: skipped as ambiguous", () => {
    const rows = [tx("e"), tx("m1", { type: "INCOME", wallet_id: "b" }), tx("m2", { type: "INCOME", wallet_id: "b", date: "2026-05-11" })];
    expect(summary(plan(rows, ["e"]))).toEqual({ changes: [], skipped: [["e", "ambiguousMatch"]] });
  });

  it("a match is used once: the second row with the same amount is converted plainly", () => {
    const rows = [tx("e1"), tx("e2", { date: "2026-05-09" }), tx("m", { type: "INCOME", wallet_id: "b" })];
    expect(summary(plan(rows, ["e1", "e2"])).changes).toEqual([
      ["e1", "a->b fee 0", "m"],
      ["m", "delete", "e1"],
      ["e2", "a->b fee 2500", ""],
    ]);
  });

  it("both halves selected: merged once, the half in b is neither skipped nor converted again", () => {
    const rows = [tx("m", { type: "INCOME", wallet_id: "b" }), tx("e")];
    const p = plan(rows);
    expect(summary(p)).toEqual({ changes: [["e", "a->b fee 0", "m"], ["m", "delete", "e"]], skipped: [] });
  });

  it("skips transfers, rows already in b and rows in another currency", () => {
    const rows = [
      tx("t", { type: "TRANSFER", to_wallet_id: "usd" }),
      tx("inb", { wallet_id: "b" }),
      tx("usd", { wallet_id: "usd", currency: "USD" }),
    ];
    expect(summary(plan(rows)).skipped).toEqual([
      ["t", "transfer"],
      ["usd", "walletCurrency"],
      ["inb", "sameWallet"],
    ]);
  });

  it("refuses an unknown wallet or a negative fee", () => {
    const c = ctx([tx("e")]);
    expect(() => planBulkEdit(c, { ids: ["e"] }, { kind: "toTransfer", wallet_id: "nope" })).toThrow("transactions.bulk.errors.unknownWallet");
    expect(() => planBulkEdit(c, { ids: ["e"] }, { kind: "toTransfer", wallet_id: "b", admin_fee: -1 })).toThrow(
      "transactions.bulk.errors.invalidFee",
    );
  });
});

describe("applyBulkEdit: one database call", () => {
  const rows = [tx("1"), tx("2", { category: "Food" }), tx("3")];
  const update = planBulkEdit(ctx(rows), { filter: {} }, { kind: "set", category: "Food", date: "2026-06-01" });

  it("sends every change in one rpc, updates as `set`, deletes as `delete`", async () => {
    const rpc = spyOn(supabase, "rpc").mockResolvedValue({ data: 3, error: null } as any);
    const progress: number[][] = [];
    const result = await applyBulkEdit(update, (done, total) => progress.push([done, total]));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]).toEqual([
      "bulk_edit_transactions",
      {
        p_changes: [
          { id: "1", op: "update", set: { category: "Food", date: "2026-06-01" } },
          { id: "2", op: "update", set: { date: "2026-06-01" } },
          { id: "3", op: "update", set: { category: "Food", date: "2026-06-01" } },
        ],
      },
    ]);
    expect(result).toEqual({ applied: ["1", "2", "3"], rollbackFailed: [] });
    expect(progress).toEqual([[3, 3]]);

    const merge = planBulkEdit(
      ctx([tx("e"), tx("m", { type: "INCOME", wallet_id: "b" })]),
      { ids: ["e"] },
      { kind: "toTransfer", wallet_id: "b" },
    );
    await applyBulkEdit(merge);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1][1]).toEqual({
      p_changes: [
        { id: "e", op: "update", set: { type: "TRANSFER", wallet_id: "a", to_wallet_id: "b", admin_fee: 0, goal_id: null } },
        { id: "m", op: "delete" },
      ],
    });
  });

  it("a refused call changes nothing and names the row", async () => {
    spyOn(supabase, "rpc").mockResolvedValue({
      data: null,
      error: { message: "transactions.errors.walletCurrencyChange", details: "3", code: "P0001" },
    } as any);
    expect(await applyBulkEdit(update)).toEqual({
      applied: [],
      error: { id: "3", message: "transactions.errors.walletCurrencyChange" },
      rollbackFailed: [],
    });
  });

  it("the function missing on the server gives notDeployed, never a slow fallback", async () => {
    const rpc = spyOn(supabase, "rpc").mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.bulk_edit_transactions(p_changes)", details: null },
    } as any);
    const from = spyOn(supabase, "from");
    from.mockClear();
    const result = await applyBulkEdit(update);
    expect(result.error?.message).toBe("transactions.bulk.errors.notDeployed");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(from).not.toHaveBeenCalled();
  });

  it("an empty plan sends nothing", async () => {
    const rpc = spyOn(supabase, "rpc");
    const empty = planBulkEdit(ctx(rows), { ids: [] }, { kind: "delete" });
    expect(await applyBulkEdit(empty)).toEqual({ applied: [], rollbackFailed: [] });
    expect(rpc).not.toHaveBeenCalled();
  });
});
