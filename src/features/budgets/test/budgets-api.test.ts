import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import {
  fetchBudgets,
  fetchBudgetById,
  createBudget,
  updateBudget,
  updateBudgetTarget,
  deleteBudget,
} from "../query/budgets";

const NOV = "2026-11";

describe("budgets API: real DB only", () => {
  it("returns [] when there are no budgets (no seeded fake rows)", async () => {
    expect(await fetchBudgets(NOV)).toEqual([]);
    expect(await fetchBudgetById("nope")).toBeNull();
  });

  it("throws DB errors instead of falling back", async () => {
    fakeSupabase.failTable("budgets", "db down");
    await expect(fetchBudgets(NOV)).rejects.toThrow("db down");
    await expect(fetchBudgetById("x")).rejects.toThrow("db down");
    await expect(createBudget({ category: "A", target_amount: 1, spent_amount: 0, period: NOV })).rejects.toThrow("db down");
    await expect(deleteBudget("x")).rejects.toThrow("db down");
  });

  it("create/update/updateTarget/delete round-trip; unknown id throws notFound", async () => {
    const b = await createBudget({ category: "Kuliner", target_amount: 500000, spent_amount: 0, period: NOV });
    expect(b.id).toBeTruthy();
    expect((await fetchBudgets(NOV)).map((x) => x.category)).toEqual(["Kuliner"]);
    await updateBudgetTarget(b.id, 700000);
    expect((await updateBudget(b.id, { category: "Makan" })).target_amount).toBe(700000);
    await deleteBudget(b.id);
    expect(await fetchBudgets(NOV)).toEqual([]);
    await expect(updateBudgetTarget("missing", 1)).rejects.toThrow("budget.errors.notFound");
    await expect(updateBudget("missing", { category: "x" })).rejects.toThrow("budget.errors.notFound");
  });

  it("does not use localStorage as a data store", async () => {
    await createBudget({ category: "Kuliner", target_amount: 1, spent_amount: 0, period: NOV });
    expect(window.localStorage.getItem("spend_budgets_store")).toBeNull();
  });
});
