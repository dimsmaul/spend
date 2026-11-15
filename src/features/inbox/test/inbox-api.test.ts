import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import { fetchInbox, createInboxItem, approveInboxItem, discardInboxItem } from "../query/inbox";

const BCA = "11111111-1111-1111-1111-111111111111";
const NOV = "2026-11";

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

describe("inbox API: real DB only", () => {
  it("empty -> []; DB error throws; no localStorage store", async () => {
    expect(await fetchInbox()).toEqual([]);
    fakeSupabase.failTable("transaction_inbox", "inbox down");
    await expect(fetchInbox()).rejects.toThrow("inbox down");
    await expect(createInboxItem({ source: "MANUAL", description: "x", amount: 1 })).rejects.toThrow("inbox down");
    fakeSupabase.failTable("transaction_inbox", null);
    await createInboxItem({ source: "MANUAL", description: "x", amount: 1 });
    expect(window.localStorage.getItem("spend_inbox_items")).toBeNull();
  });

  it("create -> fetch -> approve posts a transaction, updates wallet and budget, and leaves the inbox", async () => {
    const b = seedBudget("Kuliner");
    const item = await createInboxItem({ source: "RECEIPT", description: "Kopi", amount: 54000, category: "Kuliner", wallet_id: BCA, date: "2026-11-08" });
    expect((await fetchInbox()).map((i) => i.id)).toEqual([item.id]);
    const walletBefore = Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance);
    const txBefore = fakeSupabase.tables.transactions.length;
    await approveInboxItem(item, BCA, "Kuliner");
    expect(fakeSupabase.tables.transactions.length).toBe(txBefore + 1);
    expect(Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance)).toBe(walletBefore - 54000);
    expect(spent(b.id)).toBe(54000);
    expect(await fetchInbox()).toEqual([]);
  });

  it("approving twice posts only once", async () => {
    const item = await createInboxItem({ source: "MANUAL", description: "x", amount: 1000, wallet_id: BCA });
    const txBefore = fakeSupabase.tables.transactions.length;
    const results = await Promise.allSettled([approveInboxItem(item, BCA, "Lainnya"), approveInboxItem(item, BCA, "Lainnya")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(fakeSupabase.tables.transactions.length).toBe(txBefore + 1);
  });

  it("failed posting puts the item back to PENDING", async () => {
    const item = await createInboxItem({ source: "MANUAL", description: "x", amount: 1000, wallet_id: BCA });
    fakeSupabase.failTable("transactions", "tx down");
    await expect(approveInboxItem(item, BCA, "Lainnya")).rejects.toThrow("tx down");
    fakeSupabase.failTable("transactions", null);
    expect((await fetchInbox()).map((i) => i.id)).toEqual([item.id]);
  });

  it("discard removes from list; discarding unknown/already handled throws", async () => {
    const item = await createInboxItem({ source: "MANUAL", description: "x", amount: 1000 });
    await discardInboxItem(item.id);
    expect(await fetchInbox()).toEqual([]);
    await expect(discardInboxItem(item.id)).rejects.toThrow("inbox.errors.notPending");
  });
});
