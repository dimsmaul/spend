import { describe, it, expect, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import { fakeSupabase } from "@/test/fakeSupabase";
import {
  fetchInbox,
  createInboxItem,
  approveInboxItem,
  approveInboxItems,
  discardInboxItem,
  discardInboxItems,
  importStatement,
} from "../query/inbox";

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

describe("statement import", () => {
  const statement = {
    accountLast4: "7890",
    period: "2026-03",
    rows: [
      { index: 0, date: "2026-03-01", type: "INCOME" as const, amount: 2500000, description: "TRSF E-BANKING CR PT CONTOH", lines: [] },
      { index: 1, date: "2026-03-01", type: "EXPENSE" as const, amount: 35500, description: "TRANSAKSI DEBIT WARUNG", lines: [] },
    ],
  };

  it("adds drafts with their direction, skips them on a second import, and approves income as income", async () => {
    expect(await importStatement(statement, BCA)).toEqual({ added: 2, skipped: 0 });
    const drafts = await fetchInbox();
    expect(drafts.map((d) => [d.source, d.type, d.amount, d.date])).toEqual([
      ["BANK_PDF", "INCOME", 2500000, "2026-03-01"],
      ["BANK_PDF", "EXPENSE", 35500, "2026-03-01"],
    ]);

    // Approved rows still count as imported: the same file adds nothing.
    const income = drafts.find((d) => d.type === "INCOME")!;
    const walletBefore = Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance);
    await approveInboxItem(income, BCA, income.category, income.type);
    expect(Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance)).toBe(walletBefore + 2500000);
    expect(await importStatement(statement, BCA)).toEqual({ added: 0, skipped: 2 });

    // Drafts from elsewhere carry no direction and stay expenses.
    const receipt = await createInboxItem({ source: "RECEIPT", description: "Kopi", amount: 1 });
    expect(receipt.type).toBe("EXPENSE");
  });
});

describe("bulk actions", () => {
  // `supabase.functions` builds a new client on every read, so the spy goes on its prototype.
  const invoke = () => spyOn(Object.getPrototypeOf(supabase.functions), "invoke");

  it("approve sends the ids to the server in batches of 200 and adds up what was approved", async () => {
    const spy = invoke().mockImplementation(async (_name: string, { body }: any) => ({ data: { approved: body.ids.length }, error: null }));
    const ids = Array.from({ length: 450 }, (_, i) => `id-${i}`);
    expect(await approveInboxItems(ids, BCA)).toBe(450);
    expect(spy.mock.calls.map(([name, { body }]: any) => [name, body.ids.length, body.fallbackWalletId])).toEqual([
      ["inbox-approve", 200, BCA], ["inbox-approve", 200, BCA], ["inbox-approve", 50, BCA],
    ]);
    spy.mockRestore();
  });

  it("approve says when the function is not deployed", async () => {
    const spy = invoke().mockResolvedValue({ data: null, error: { context: new Response(null, { status: 404 }) } });
    await expect(approveInboxItems(["a"], null)).rejects.toThrow("inbox.errors.notDeployed");
    spy.mockResolvedValue({ data: null, error: { context: new Response(null, { status: 500 }) } });
    await expect(approveInboxItems(["a"], null)).rejects.toThrow("inbox.errors.bulkFailed");
    spy.mockRestore();
  });

  it("discard handles every pending draft in one update and leaves handled ones alone", async () => {
    const a = await createInboxItem({ source: "MANUAL", description: "a", amount: 1 });
    const b = await createInboxItem({ source: "MANUAL", description: "b", amount: 2 });
    const c = await createInboxItem({ source: "MANUAL", description: "c", amount: 3 });
    fakeSupabase.tables.transaction_inbox.find((row) => row.id === b.id)!.status = "APPROVED";
    await discardInboxItems([a.id, b.id]);
    const status = (id: string) => fakeSupabase.tables.transaction_inbox.find((row) => row.id === id)!.status;
    expect([status(a.id), status(b.id), status(c.id)]).toEqual(["DISCARDED", "APPROVED", "PENDING"]);
  });
});

describe("statement import with category rules", () => {
  const BCA_WALLET = BCA;
  const rows = [
    { index: 0, date: "2026-03-01", type: "EXPENSE" as const, amount: 35500, description: "TRANSAKSI DEBIT WARUNG BAHAGIA", lines: [] },
    { index: 1, date: "2026-03-02", type: "EXPENSE" as const, amount: 12000, description: "QR GOJEK RIDE", lines: [] },
    { index: 2, date: "2026-03-03", type: "EXPENSE" as const, amount: 9000, description: "BIAYA ADM", lines: [] },
    { index: 3, date: "2026-03-04", type: "INCOME" as const, amount: 500000, description: "TRSF E-BANKING CR PT CONTOH", lines: [] },
    { index: 4, date: "2026-03-05", type: "INCOME" as const, amount: 100000, description: "TRSF E-BANKING CR GRAB REFUND", lines: [] },
  ];
  const statement = { accountLast4: "7890", period: "2026-03", rows };
  const rule = (position: number, category: string, pattern: string) => {
    if (!fakeSupabase.tables.categories.some((c) => c.name === category)) {
      fakeSupabase.tables.categories.push({ id: `c-${category}`, name: category });
    }
    fakeSupabase.tables.category_rules.push({ id: `r${position}`, category_id: `c-${category}`, pattern, position });
  };
  const categories = async () => (await fetchInbox()).sort((a, b) => a.date.localeCompare(b.date)).map((d) => d.category);

  it("uses the first matching rule, ignoring case and array order, else today's defaults", async () => {
    rule(2, "Kuliner", "warung");
    rule(1, "Transport", "/gojek|grab/i");
    rule(3, "Belanja", "WARUNG|GOJEK");
    await importStatement(statement, BCA_WALLET);
    expect(await categories()).toEqual(["Kuliner", "Transport", "Lainnya", "Pendapatan Lain-lain", "Transport"]);
  });

  it("skips a broken rule and imports everything anyway", async () => {
    rule(1, "Transport", "(broken");
    rule(2, "Kuliner", "warung");
    expect(await importStatement(statement, BCA_WALLET)).toEqual({ added: 5, skipped: 0 });
    expect((await categories())[0]).toBe("Kuliner");
  });

  it("keeps the defaults when the rules cannot be read", async () => {
    rule(1, "Kuliner", "warung");
    fakeSupabase.failTable("category_rules", "rules down");
    expect(await importStatement(statement, BCA_WALLET)).toEqual({ added: 5, skipped: 0 });
    expect(await categories()).toEqual(["Lainnya", "Lainnya", "Lainnya", "Pendapatan Lain-lain", "Pendapatan Lain-lain"]);
  });
});
