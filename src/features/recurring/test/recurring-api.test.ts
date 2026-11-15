import { describe, it, expect } from "bun:test";
import {
  fetchRecurringRules,
  createRecurringRule,
  togglePauseRecurringRule,
  deleteRecurringRule,
} from "../query/recurring";
import { fakeSupabase } from "@/test/fakeSupabase";

const MANDIRI = "22222222-2222-2222-2222-222222222222";

describe("C. Recurring", () => {
  it("toggle pause persists and is reflected on refetch", async () => {
    await togglePauseRecurringRule("r1", true);
    expect((await fetchRecurringRules()).find((r) => r.id === "r1")!.is_paused).toBe(true);
    await togglePauseRecurringRule("r3", false);
    expect((await fetchRecurringRules()).find((r) => r.id === "r3")!.is_paused).toBe(false);
  });

  it("create links the rule to the category row; an unknown name leaves category_id empty", async () => {
    fakeSupabase.tables.categories.push({ id: "c-tagihan", name: "Tagihan" });
    const a = await createRecurringRule({ name: "Listrik", amount: 1, next_due_date: "2026-12-01", category: "Tagihan", wallet_id: MANDIRI });
    const b = await createRecurringRule({ name: "Lain", amount: 1, next_due_date: "2026-12-01", category: "Tidak Ada", wallet_id: MANDIRI });
    const rows = fakeSupabase.tables.recurring_rules;
    expect(rows.find((r) => r.id === a.id)!.category_id).toBe("c-tagihan");
    expect(rows.find((r) => r.id === b.id)!.category_id).toBeUndefined();
  });

  it("toggle on a missing id fails instead of silently succeeding", async () => {
    await expect(togglePauseRecurringRule("not-there", true)).rejects.toThrow("recurring.errors.notFound");
  });

  it("create stores a real wallet; delete removes; empty gives []; errors surface", async () => {
    const r = await createRecurringRule({
      name: "Gym",
      amount: 300000,
      next_due_date: "2026-12-01",
      category: "Tagihan",
      wallet_id: MANDIRI,
    });
    expect(r.wallet_name).toBe("Mandiri");
    expect(r.is_paused).toBe(false);
    await deleteRecurringRule(r.id);
    expect((await fetchRecurringRules()).some((x) => x.id === r.id)).toBe(false);
    await expect(
      createRecurringRule({ name: "x", amount: 0, next_due_date: "2026-12-01", category: "Tagihan" })
    ).rejects.toThrow("recurring.errors.invalidAmount");
    fakeSupabase.tables.recurring_rules = [];
    expect(await fetchRecurringRules()).toEqual([]);
    fakeSupabase.failTable("recurring_rules", "down");
    await expect(fetchRecurringRules()).rejects.toThrow("down");
  });
});
