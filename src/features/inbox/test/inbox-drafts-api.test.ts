// The two inbox queries the advisor uses: sending rows as drafts, and changing a draft before approval.
import { describe, expect, it } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import { createInboxItem, createInboxItems, discardInboxItem, fetchInbox, updateInboxItem } from "../query/inbox";

const WALLET = "11111111-1111-1111-1111-111111111111";

describe("inbox drafts from the advisor", () => {
  it("saves rows as PENDING drafts in one go, each with its type", async () => {
    const count = await createInboxItems([
      { type: "EXPENSE", description: "Lunch", amount: 50, date: "2026-11-02", category: "Food", wallet_id: WALLET },
      { type: "INCOME", description: "Pay", amount: 100, date: "2026-11-03", category: "Salary", wallet_id: WALLET },
    ]);
    expect(count).toBe(2);
    const drafts = await fetchInbox();
    expect(drafts.map((d) => [d.description, d.type, d.source, d.status, d.wallet_id])).toEqual([
      ["Pay", "INCOME", "MANUAL", "PENDING", WALLET],
      ["Lunch", "EXPENSE", "MANUAL", "PENDING", WALLET],
    ]);
    expect(await createInboxItems([])).toBe(0);
  });

  it("changes a pending draft, keeping what else raw_data holds, and refuses a handled one", async () => {
    const item = await createInboxItem({ source: "BANK_PDF", description: "x", amount: 1, raw_data: { ref: "bca:1", type: "EXPENSE" } });
    await updateInboxItem(item.id, { category: "Transport", type: "INCOME", date: "2026-11-05" });
    const row = fakeSupabase.tables.transaction_inbox.find((r) => r.id === item.id)!;
    expect(row.category).toBe("Transport");
    expect(row.date).toBe("2026-11-05");
    expect(row.raw_data).toEqual({ ref: "bca:1", type: "INCOME" });
    expect((await fetchInbox())[0].type).toBe("INCOME");

    await discardInboxItem(item.id);
    await expect(updateInboxItem(item.id, { category: "Food" })).rejects.toThrow("inbox.errors.notPending");
  });
});
