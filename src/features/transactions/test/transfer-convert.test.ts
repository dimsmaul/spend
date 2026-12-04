import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import type { Transaction } from "@/types";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
  fetchTransactions,
  walletDeltas,
  walletDeltaDiff,
} from "../query/transactions";
import {
  buildConvertParams,
  buildRevertParams,
  findTransferMatches,
  mergeIntoTransfer,
} from "../query/transfer-convert";

const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";

const balance = (id: string) => Number(fakeSupabase.tables.wallets.find((w) => w.id === id)!.balance);
const spent = (id: string) => Number(fakeSupabase.tables.budgets.find((b) => b.id === id)!.spent_amount);
const goalAmount = (id: string) => Number(fakeSupabase.tables.goals.find((g) => g.id === id)!.current_amount);
const load = async (id: string): Promise<Transaction> => (await fetchTransactions()).find((t) => t.id === id)!;

function seedBudget(category: string, period = "2026-11") {
  const row = { id: `b-${category}`, category, target_amount: 1_000_000, spent_amount: 0, period, color: null };
  fakeSupabase.tables.budgets.push(row);
  fakeSupabase.tables.categories.push({ id: `c-${category}`, name: category });
  fakeSupabase.tables.budget_categories.push({ budget_id: row.id, category_id: `c-${category}` });
  return row;
}

const expense = (over: Record<string, unknown> = {}) => ({
  type: "EXPENSE" as const,
  amount: 200_000,
  category: "Kuliner",
  description: "Pindah dana",
  wallet_id: BCA,
  date: "2026-11-10",
  ...over,
});

describe("walletDeltas / walletDeltaDiff (pure)", () => {
  it("income credits, expense debits, transfer debits amount + fee and credits the destination", () => {
    expect(walletDeltas({ type: "INCOME", amount: 100, wallet_id: "a" })).toEqual({ a: 100 });
    expect(walletDeltas({ type: "EXPENSE", amount: 100, wallet_id: "a" })).toEqual({ a: -100 });
    expect(walletDeltas({ type: "TRANSFER", amount: 100, admin_fee: 6, wallet_id: "a", to_wallet_id: "b" })).toEqual({
      a: -106,
      b: 100,
    });
  });

  it("diff of expense -> transfer leaves the source untouched and credits the destination", () => {
    const d = walletDiff("EXPENSE", "TRANSFER");
    expect(d).toEqual({ b: 100 });
  });

  it("diff of income(b) -> transfer(a -> b) only debits the new payer", () => {
    const d = walletDeltaDiff(
      { type: "INCOME", amount: 100, wallet_id: "b" },
      { type: "TRANSFER", amount: 100, wallet_id: "a", to_wallet_id: "b" }
    );
    expect(d).toEqual({ a: -100 });
  });

  it("diff of identical rows is empty", () => {
    expect(walletDiff("EXPENSE", "EXPENSE")).toEqual({});
  });
});

function walletDiff(from: "EXPENSE" | "TRANSFER", to: "EXPENSE" | "TRANSFER") {
  const mk = (type: "EXPENSE" | "TRANSFER") => ({
    type,
    amount: 100,
    wallet_id: "a",
    to_wallet_id: type === "TRANSFER" ? "b" : null,
  });
  return walletDeltaDiff(mk(from), mk(to));
}

describe("convert an expense into a transfer", () => {
  it("keeps the source debit, credits the destination, drops it from budgets and the goal", async () => {
    const budget = seedBudget("Kuliner");
    const tx = await createTransaction(expense({ goal_id: "g2" }));
    const bcaAfterExpense = balance(BCA);
    const mandiriBefore = balance(MANDIRI);
    expect(spent(budget.id)).toBe(200_000);
    const goalBefore = goalAmount("g2");

    const converted = await updateTransaction(buildConvertParams(tx, MANDIRI));

    expect(converted.type).toBe("TRANSFER");
    expect(converted.wallet_id).toBe(BCA);
    expect(converted.to_wallet_id).toBe(MANDIRI);
    expect(converted.category).toBe("Kuliner"); // kept, so a revert loses nothing
    expect(balance(BCA)).toBe(bcaAfterExpense); // still debited, exactly once
    expect(balance(MANDIRI)).toBe(mandiriBefore + 200_000);
    expect(spent(budget.id)).toBe(0);
    expect(goalAmount("g2")).toBe(goalBefore - 200_000);
  });

  it("an admin fee is debited from the source on top of the amount", async () => {
    const tx = await createTransaction(expense());
    const bca = balance(BCA);
    await updateTransaction(buildConvertParams(tx, MANDIRI, 6500));
    expect(balance(BCA)).toBe(bca - 6500);
  });

  it("rejects the same wallet and an already converted row", async () => {
    const tx = await createTransaction(expense());
    expect(() => buildConvertParams(tx, BCA)).toThrow("wallets.errors.sameWallet");
    const converted = await updateTransaction(buildConvertParams(tx, MANDIRI));
    expect(() => buildConvertParams(converted, MANDIRI)).toThrow("transactions.errors.alreadyTransfer");
  });

  it("a transfer without a distinct destination is refused and changes nothing", async () => {
    const tx = await createTransaction(expense());
    const bca = balance(BCA);
    await expect(updateTransaction({ id: tx.id, type: "TRANSFER", to_wallet_id: null })).rejects.toThrow(
      "transactions.errors.transferWalletRequired"
    );
    expect(balance(BCA)).toBe(bca);
    expect((await load(tx.id)).type).toBe("EXPENSE");
  });
});

describe("convert an income into a transfer", () => {
  it("the picked wallet becomes the payer, the income wallet keeps its credit", async () => {
    const tx = await createTransaction(expense({ type: "INCOME", wallet_id: MANDIRI }));
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);

    const converted = await updateTransaction(buildConvertParams(tx, BCA));

    expect(converted.wallet_id).toBe(BCA);
    expect(converted.to_wallet_id).toBe(MANDIRI);
    expect(balance(BCA)).toBe(bca - 200_000);
    expect(balance(MANDIRI)).toBe(mandiri);
  });
});

describe("revert a transfer", () => {
  it("back to expense restores every balance and the budget spend", async () => {
    const budget = seedBudget("Kuliner");
    const tx = await createTransaction(expense());
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);
    const converted = await updateTransaction(buildConvertParams(tx, MANDIRI, 6500));

    const back = await updateTransaction(buildRevertParams(converted, "EXPENSE"));

    expect(back.type).toBe("EXPENSE");
    expect(back.to_wallet_id).toBeNull();
    expect(balance(BCA)).toBe(bca);
    expect(balance(MANDIRI)).toBe(mandiri);
    expect(spent(budget.id)).toBe(200_000);
  });

  it("back to income keeps the receiving wallet and returns the payer's money", async () => {
    const tx = await createTransaction(expense({ type: "INCOME", wallet_id: MANDIRI }));
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);
    const converted = await updateTransaction(buildConvertParams(tx, BCA));

    const back = await updateTransaction(buildRevertParams(converted, "INCOME"));

    expect(back.type).toBe("INCOME");
    expect(back.wallet_id).toBe(MANDIRI);
    expect(balance(BCA)).toBe(bca);
    expect(balance(MANDIRI)).toBe(mandiri);
  });

  it("only a transfer can be reverted", async () => {
    const tx = await createTransaction(expense());
    expect(() => buildRevertParams(tx, "EXPENSE")).toThrow("transactions.errors.notTransfer");
  });
});

describe("create / delete a transfer row", () => {
  it("createTransaction TRANSFER moves money like transferBetweenWallets, delete reverses both wallets", async () => {
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);
    const tx = await createTransaction({
      type: "TRANSFER",
      amount: 300_000,
      admin_fee: 2500,
      category: "Transfer Antar Dompet",
      description: "t",
      wallet_id: BCA,
      to_wallet_id: MANDIRI,
      date: "2026-11-10",
    });
    expect(balance(BCA)).toBe(bca - 302_500);
    expect(balance(MANDIRI)).toBe(mandiri + 300_000);

    await deleteTransaction(tx.id);

    expect(balance(BCA)).toBe(bca);
    expect(balance(MANDIRI)).toBe(mandiri);
  });
});

describe("merge an expense/income pair into one transfer", () => {
  it("one transfer remains, balances and totals are exactly what the two rows already produced", async () => {
    const budget = seedBudget("Kuliner");
    const out = await createTransaction(expense({ wallet_id: BCA }));
    const inn = await createTransaction(expense({ type: "INCOME", wallet_id: MANDIRI, category: "Lainnya", date: "2026-11-11" }));
    const bca = balance(BCA);
    const mandiri = balance(MANDIRI);

    await mergeIntoTransfer(await load(out.id), await load(inn.id));

    const rows = await fetchTransactions();
    expect(rows.some((r) => r.id === inn.id)).toBe(false);
    const merged = rows.find((r) => r.id === out.id)!;
    expect([merged.type, merged.wallet_id, merged.to_wallet_id]).toEqual(["TRANSFER", BCA, MANDIRI]);
    expect(balance(BCA)).toBe(bca);
    expect(balance(MANDIRI)).toBe(mandiri);
    expect(spent(budget.id)).toBe(0);
  });

  it("refuses rows that are not an expense + income of the same amount", async () => {
    const a = await createTransaction(expense());
    const b = await createTransaction(expense({ type: "INCOME", wallet_id: MANDIRI, amount: 1 }));
    await expect(mergeIntoTransfer(await load(a.id), await load(b.id))).rejects.toThrow("transactions.errors.mergeAmount");
    await expect(mergeIntoTransfer(await load(b.id), await load(a.id))).rejects.toThrow("transactions.errors.mergeTypes");
  });
});

describe("findTransferMatches", () => {
  const row = (over: Partial<Transaction>): Transaction => ({
    id: "x",
    type: "EXPENSE",
    amount: 100,
    category: "c",
    description: "d",
    date: "2026-11-10",
    wallet_id: "a",
    ...over,
  });

  it("matches the opposite type, same amount, other wallet, within 3 days, closest first", () => {
    const tx = row({ id: "t" });
    const all = [
      tx,
      row({ id: "far", type: "INCOME", wallet_id: "b", date: "2026-11-14" }),
      row({ id: "d2", type: "INCOME", wallet_id: "b", date: "2026-11-12" }),
      row({ id: "d0", type: "INCOME", wallet_id: "c", date: "2026-11-10" }),
      row({ id: "sameWallet", type: "INCOME", wallet_id: "a" }),
      row({ id: "otherAmt", type: "INCOME", wallet_id: "b", amount: 99 }),
      row({ id: "sameType", type: "EXPENSE", wallet_id: "b" }),
      row({ id: "xfer", type: "TRANSFER", wallet_id: "b" }),
    ];
    expect(findTransferMatches(tx, all).map((m) => m.id)).toEqual(["d0", "d2"]);
  });

  it("an income finds the expense, a transfer finds nothing", () => {
    const inn = row({ id: "i", type: "INCOME", wallet_id: "b" });
    expect(findTransferMatches(inn, [inn, row({ id: "e" })]).map((m) => m.id)).toEqual(["e"]);
    expect(findTransferMatches(row({ type: "TRANSFER" }), [row({ id: "e", type: "INCOME", wallet_id: "b" })])).toEqual([]);
  });
});
