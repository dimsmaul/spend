import { describe, it, expect } from "bun:test";
import { fetchGoals, createGoal, depositToGoal, deleteGoal, goalProgress, goalRemaining } from "../query/goals";
import { createTransaction, updateTransaction, deleteTransaction, fetchTransactions } from "@/features/transactions/query/transactions";
import { adjustNumeric } from "@/lib/api/atomic";
import { fakeSupabase } from "@/test/fakeSupabase";

const BCA = "11111111-1111-1111-1111-111111111111";
const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const goalRow = (id: string) => fakeSupabase.tables.goals.find((g) => g.id === id)!;

describe("D. Goals", () => {
  it("progress is clamped 0-100 and NaN-safe; remaining never negative", () => {
    expect(goalProgress(50, 100)).toBe(50);
    expect(goalProgress(250, 100)).toBe(100);
    expect(goalProgress(-5, 100)).toBe(0);
    expect(goalProgress(10, 0)).toBe(0);
    expect(goalProgress(Number.NaN, 100)).toBe(0);
    expect(goalRemaining(40, 100)).toBe(60);
    expect(goalRemaining(150, 100)).toBe(0);
  });

  it("createGoal saves icon and does not invent a deadline", async () => {
    const g = await createGoal({ name: "Motor", target_amount: 1000, icon: "🏍️" });
    expect(g.icon).toBe("🏍️");
    expect(g.deadline).toBeNull();
    expect(goalRow(g.id).deadline).toBeNull();
  });

  it("depositToGoal only raises the goal (earmark): every wallet balance is unchanged; history row kept", async () => {
    const balancesBefore = fakeSupabase.tables.wallets.map((w) => w.balance);
    await depositToGoal({ goalId: "g1", amount: 1000 });
    expect(goalRow("g1").current_amount).toBe(18500000 + 1000);
    expect(fakeSupabase.tables.wallets.map((w) => w.balance)).toEqual(balancesBefore);
    expect(fakeSupabase.tables.goal_transactions).toHaveLength(1);

    await expect(depositToGoal({ goalId: "g1", amount: 0 })).rejects.toThrow("goals.errors.invalidAmount");
    await expect(depositToGoal({ goalId: "nope", amount: 5 })).rejects.toThrow("goals.errors.notFound");
    expect(fakeSupabase.tables.goal_transactions).toHaveLength(1);
    expect(fakeSupabase.tables.wallets.map((w) => w.balance)).toEqual(balancesBefore);
  });

  describe("goal = part of a wallet (earmark) semantics", () => {
    const setup = (wallet: number, goal: number) => {
      fakeSupabase.tables.wallets = [
        { id: "w", name: "W", type: "BANK", balance: wallet, goal_ids: ["g"], is_archived: false },
      ];
      fakeSupabase.tables.goals = [
        { id: "g", name: "G", target_amount: 10_000_000, current_amount: goal, wallet_id: "w" },
      ];
      fakeSupabase.tables.transactions = [];
    };
    const w = () => fakeSupabase.tables.wallets[0].balance;
    const g = () => fakeSupabase.tables.goals[0].current_amount;
    const tx = (type: "INCOME" | "EXPENSE", amount: number) =>
      createTransaction({ type, amount, category: "x", description: "x", wallet_id: "w", goal_id: "g" });

    it("income cannot be linked to a goal: wallet 10jt + 5jt -> 15jt, goal stays 0, goal_id null", async () => {
      setup(10_000_000, 0);
      const created = await tx("INCOME", 5_000_000);
      expect(w()).toBe(15_000_000);
      expect(g()).toBe(0);
      expect(created.goal_id).toBeNull();
      expect(fakeSupabase.tables.transactions[0].goal_id).toBeNull();
    });

    it("expense saved into a goal moves wallet down and goal up: wallet 15jt, goal 5jt, 2jt -> 13jt / 7jt", async () => {
      setup(15_000_000, 5_000_000);
      await tx("EXPENSE", 2_000_000);
      expect(w()).toBe(13_000_000);
      expect(g()).toBe(7_000_000);
    });

    it("editing the amount adjusts both by the net difference, deleting restores both", async () => {
      setup(15_000_000, 5_000_000);
      const created = await tx("EXPENSE", 2_000_000);

      await updateTransaction({ id: created.id, amount: 3_000_000 }); // 1jt more expense
      expect(w()).toBe(12_000_000);
      expect(g()).toBe(8_000_000);

      await updateTransaction({ id: created.id, amount: 500_000 }); // back down
      expect(w()).toBe(14_500_000);
      expect(g()).toBe(5_500_000);

      await deleteTransaction(created.id);
      expect(w()).toBe(15_000_000);
      expect(g()).toBe(5_000_000);
    });

    it("an expense may drive the wallet negative while raising the goal; delete restores", async () => {
      setup(200_000, 100_000);
      const created = await tx("EXPENSE", 700_000);
      expect(g()).toBe(800_000);
      expect(w()).toBe(-500_000);
      await deleteTransaction(created.id);
      expect(g()).toBe(100_000);
      expect(w()).toBe(200_000);
    });
  });

  it("deleteGoal removes the dangling id from wallet.goal_ids", async () => {
    await deleteGoal("g1");
    expect((await fetchGoals()).map((g) => g.id)).toEqual(["g2"]);
    expect(walletRow(BCA).goal_ids).toEqual([]);
  });

  it("goal attribution: EXPENSE increases, update nets the difference, flip to INCOME reverses and unlinks, delete reverses", async () => {
    const tx = await createTransaction({
      type: "EXPENSE",
      amount: 1000,
      category: "Gaji",
      description: "x",
      wallet_id: BCA,
      goal_id: "g1",
    });
    expect(goalRow("g1").current_amount).toBe(18500000 + 1000);
    expect(walletRow(BCA).balance).toBe(14500000 - 1000);

    await updateTransaction({ id: tx.id, amount: 1500 });
    expect(goalRow("g1").current_amount).toBe(18500000 + 1500);
    expect(walletRow(BCA).balance).toBe(14500000 - 1500);

    const flipped = await updateTransaction({ id: tx.id, type: "INCOME" });
    expect(flipped.goal_id).toBeNull();
    expect(goalRow("g1").current_amount).toBe(18500000);
    expect(walletRow(BCA).balance).toBe(14500000 + 1500);

    await deleteTransaction(tx.id);
    expect(goalRow("g1").current_amount).toBe(18500000);
    expect(walletRow(BCA).balance).toBe(14500000);
  });

  it("a failing goal adjustment rolls back the new transaction and the wallet change", async () => {
    await expect(
      createTransaction({ type: "EXPENSE", amount: 50, category: "x", description: "x", wallet_id: BCA, goal_id: "ghost" })
    ).rejects.toThrow("goals.errors.notFound");
    expect(walletRow(BCA).balance).toBe(14500000);
    expect(fakeSupabase.tables.transactions).toHaveLength(4);
  });

  it("transactions API surfaces errors and returns [] for an empty table", async () => {
    fakeSupabase.tables.transactions = [];
    expect(await fetchTransactions()).toEqual([]);
    fakeSupabase.failTable("transactions", "nope");
    await expect(fetchTransactions()).rejects.toThrow("nope");
  });

  it("many concurrent goal adjustments are all applied (no lost updates)", async () => {
    await Promise.all(Array.from({ length: 10 }, () => adjustNumeric("goals", "g2", "current_amount", 100)));
    expect(goalRow("g2").current_amount).toBe(4500000 + 1000);
  });
});
