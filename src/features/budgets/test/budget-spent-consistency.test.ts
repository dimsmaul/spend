import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import { createBudget, updateBudget, deleteCategoryAndRecalc, recomputeSpent, fetchBudgets, fetchBudgetById } from "../query/budgets";
import { createTransaction, updateTransaction, deleteTransaction } from "@/features/transactions/query/transactions";

const BCA = "11111111-1111-1111-1111-111111111111";
const NOV = "2026-11";
const DEC = "2026-12";

function seedBudget(category: string, period = NOV, spent = 0, target = 1000000) {
  const row = { id: `b-${category}-${period}`, category, target_amount: target, spent_amount: spent, period, color: null };
  fakeSupabase.tables.budgets.push(row);
  // the budget covers the category named like it
  if (!fakeSupabase.tables.categories.some((c) => c.name === category)) {
    fakeSupabase.tables.categories.push({ id: `c-${category}`, name: category });
  }
  fakeSupabase.tables.budget_categories.push({ budget_id: row.id, category_id: `c-${category}` });
  return row;
}
const spent = (id: string) => Number(fakeSupabase.tables.budgets.find((b) => b.id === id)!.spent_amount);
const expense = (over: Record<string, unknown> = {}) => ({
  type: "EXPENSE" as const,
  amount: 100000,
  category: "Kuliner",
  description: "x",
  wallet_id: BCA,
  date: "2026-11-10",
  ...over,
});

describe("budgets.spent_amount stays consistent with transactions", () => {
  it("create expense adds, income does not", async () => {
    const b = seedBudget("Kuliner");
    await createTransaction(expense());
    expect(spent(b.id)).toBe(100000);
    await createTransaction(expense({ type: "INCOME", amount: 999 }));
    expect(spent(b.id)).toBe(100000);
  });

  it("one budget covering several categories is deducted by each of them, and not by others", async () => {
    const b = seedBudget("Kuliner");
    fakeSupabase.tables.categories.push({ id: "c-Belanja", name: "Belanja" }, { id: "c-Hiburan", name: "Hiburan" });
    fakeSupabase.tables.budget_categories.push({ budget_id: b.id, category_id: "c-Belanja" });
    await createTransaction(expense({ category: "Kuliner" }));
    await createTransaction(expense({ category: "Belanja", amount: 50000 }));
    await createTransaction(expense({ category: "Hiburan", amount: 7000 }));
    expect(spent(b.id)).toBe(150000);
  });

  it("setting categories on a budget counts the transactions that already exist (e.g. imported before)", async () => {
    // transactions first, budget and its categories afterwards (start without the seeded sample transactions)
    fakeSupabase.tables.transactions = [];
    fakeSupabase.tables.categories.push({ id: "c-Kuliner", name: "Kuliner" }, { id: "c-Belanja", name: "Belanja" });
    await createTransaction(expense({ category: "Kuliner", amount: 40000 }));
    await createTransaction(expense({ category: "Belanja", amount: 25000 }));
    await createTransaction(expense({ category: "Kuliner", amount: 9000, date: "2026-12-02" })); // other month
    await createTransaction(expense({ type: "INCOME", category: "Kuliner", amount: 777 }));
    const created = await createBudget({
      category: "Makan",
      target_amount: 500000,
      spent_amount: 0,
      period: NOV,
      category_ids: ["c-Kuliner"],
    });
    expect(spent(created.id)).toBe(40000);
    await updateBudget(created.id, { category_ids: ["c-Kuliner", "c-Belanja"] });
    expect(spent(created.id)).toBe(65000);
    await updateBudget(created.id, { category_ids: [] });
    expect(spent(created.id)).toBe(0);
  });

  it("deleting a category removes it from the budgets that covered it and recalculates them", async () => {
    fakeSupabase.tables.transactions = [];
    fakeSupabase.tables.categories.push({ id: "c-Kuliner", name: "Kuliner" }, { id: "c-Belanja", name: "Belanja" });
    await createTransaction(expense({ category: "Kuliner", amount: 40000 }));
    await createTransaction(expense({ category: "Belanja", amount: 25000 }));
    const created = await createBudget({
      category: "Makan",
      target_amount: 500000,
      spent_amount: 0,
      period: NOV,
      category_ids: ["c-Kuliner", "c-Belanja"],
    });
    expect(spent(created.id)).toBe(65000);
    await deleteCategoryAndRecalc("c-Belanja");
    expect(fakeSupabase.tables.categories.some((c) => c.id === "c-Belanja")).toBe(false);
    expect(fakeSupabase.tables.budget_categories.some((l) => l.category_id === "c-Belanja")).toBe(false);
    expect(spent(created.id)).toBe(40000);
  });

  it("cut-off: with the last workday as cut-off, Oct 30 2026 counts for November and Oct 29 for October", async () => {
    fakeSupabase.tables.transactions = [];
    fakeSupabase.tables.app_settings.push({ key: "cutoff", value: { mode: "LAST_WORKDAY", day: 1, starts: {} } });
    const oct = seedBudget("Kuliner", "2026-10");
    const nov = seedBudget("Kuliner", NOV);
    await createTransaction(expense({ date: "2026-10-29", amount: 10000 }));
    await createTransaction(expense({ date: "2026-10-30", amount: 20000 })); // cut-off day: opens November
    await createTransaction(expense({ date: "2026-11-15", amount: 30000 }));
    expect(spent(oct.id)).toBe(10000);
    expect(spent(nov.id)).toBe(50000);
    // editing the date across the cut-off moves the spend
    const tx = fakeSupabase.tables.transactions.find((t) => t.date === "2026-10-30")!;
    await updateTransaction({ id: tx.id, date: "2026-10-29" });
    expect(spent(oct.id)).toBe(30000);
    expect(spent(nov.id)).toBe(30000);
    // and recalculating from scratch agrees
    await recomputeSpent(nov.id);
    expect(spent(nov.id)).toBe(30000);
  });

  it("reads are calculated live: rows written behind the app's back and a cut-off change show up without re-saving", async () => {
    fakeSupabase.tables.transactions = [];
    fakeSupabase.tables.categories.push({ id: "c-Kuliner", name: "Kuliner" });
    const b = seedBudget("Kuliner"); // links itself to c-Kuliner
    // inserted directly (an import / SQL seed): the stored spent_amount knows nothing about them
    fakeSupabase.tables.transactions.push(
      { id: "x1", type: "EXPENSE", amount: 40000, category: "Kuliner", description: "a", date: "2026-11-05", wallet_id: BCA, created_at: "t" },
      { id: "x2", type: "EXPENSE", amount: 15000, category: "Kuliner", description: "b", date: "2026-10-30", wallet_id: BCA, created_at: "t" },
    );
    expect(spent(b.id)).toBe(0);
    expect((await fetchBudgets(NOV))[0].spent_amount).toBe(40000);
    expect((await fetchBudgetById(b.id))!.spent_amount).toBe(40000);
    // switching the cut-off to the last workday moves Oct 30 into November: no re-save needed
    fakeSupabase.tables.app_settings.push({ key: "cutoff", value: { mode: "LAST_WORKDAY", day: 1, starts: {} } });
    expect((await fetchBudgets(NOV))[0].spent_amount).toBe(55000);
  });

  it("edit amount applies only the difference", async () => {
    const b = seedBudget("Kuliner");
    const tx = await createTransaction(expense());
    await updateTransaction({ id: tx.id, amount: 250000 });
    expect(spent(b.id)).toBe(250000);
    await updateTransaction({ id: tx.id, amount: 50000 });
    expect(spent(b.id)).toBe(50000);
  });

  it("edit category moves the spend between budgets", async () => {
    const food = seedBudget("Kuliner");
    const shop = seedBudget("Belanja");
    const tx = await createTransaction(expense());
    await updateTransaction({ id: tx.id, category: "Belanja" });
    expect(spent(food.id)).toBe(0);
    expect(spent(shop.id)).toBe(100000);
  });

  it("edit category AND amount together", async () => {
    const food = seedBudget("Kuliner");
    const shop = seedBudget("Belanja");
    const tx = await createTransaction(expense());
    await updateTransaction({ id: tx.id, category: "Belanja", amount: 30000 });
    expect(spent(food.id)).toBe(0);
    expect(spent(shop.id)).toBe(30000);
  });

  it("edit date into another month moves the spend between periods", async () => {
    const nov = seedBudget("Kuliner", NOV);
    const dec = seedBudget("Kuliner", DEC);
    const tx = await createTransaction(expense());
    await updateTransaction({ id: tx.id, date: "2026-12-02" });
    expect(spent(nov.id)).toBe(0);
    expect(spent(dec.id)).toBe(100000);
  });

  it("changing type EXPENSE <-> INCOME adds/removes the spend", async () => {
    const b = seedBudget("Kuliner");
    const tx = await createTransaction(expense());
    await updateTransaction({ id: tx.id, type: "INCOME" });
    expect(spent(b.id)).toBe(0);
    await updateTransaction({ id: tx.id, type: "EXPENSE" });
    expect(spent(b.id)).toBe(100000);
  });

  it("delete reverses the spend; deleting twice does not double-reverse", async () => {
    const b = seedBudget("Kuliner");
    const keep = await createTransaction(expense({ amount: 40000 }));
    const tx = await createTransaction(expense());
    expect(spent(b.id)).toBe(140000);
    await deleteTransaction(tx.id);
    await deleteTransaction(tx.id);
    expect(spent(b.id)).toBe(40000);
    expect(keep.id).toBeTruthy();
  });

  it("spend never goes below 0", async () => {
    const b = seedBudget("Kuliner", NOV, 10000);
    const tx = await createTransaction(expense({ amount: 5000 }));
    fakeSupabase.tables.budgets.find((x) => x.id === b.id)!.spent_amount = 1000; // drifted data
    await deleteTransaction(tx.id);
    expect(spent(b.id)).toBe(0);
  });

  it("transaction in a category/month without a budget works and touches no budget", async () => {
    const b = seedBudget("Kuliner");
    const tx = await createTransaction(expense({ category: "Hobi" }));
    await updateTransaction({ id: tx.id, amount: 1 });
    await deleteTransaction(tx.id);
    expect(spent(b.id)).toBe(0);
  });

  it("10 concurrent expenses all land (CAS, no lost update)", async () => {
    const b = seedBudget("Kuliner");
    await Promise.all(Array.from({ length: 10 }, () => createTransaction(expense({ amount: 1000 }))));
    expect(spent(b.id)).toBe(10000);
  });

  it("budget write failure on create rolls the transaction and wallet back", async () => {
    seedBudget("Kuliner");
    const before = Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance);
    const txBefore = fakeSupabase.tables.transactions.length;
    // fail only the budget update: select works, update path throws via a failing table after first read
    fakeSupabase.failTable("budgets", "budget write failed");
    await expect(createTransaction(expense())).rejects.toThrow("budget write failed");
    fakeSupabase.failTable("budgets", null);
    expect(Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance)).toBe(before);
    expect(fakeSupabase.tables.transactions.length).toBe(txBefore);
  });
});
