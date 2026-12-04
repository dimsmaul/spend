import { describe, it, expect, beforeEach } from "bun:test";
import {
  isGoalConnectedToWallet,
  getConnectedGoalsForWallet,
  updateWalletGoals,
} from "@/features/wallets/query/wallets";
import {
  calculateGoalContribution,
  calculateSameGoalDelta,
  calculateGoalAttributionDeltas,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from "@/features/transactions/query/transactions";
import { fakeSupabase } from "@/test/fakeSupabase";
import type { Wallet, Goal, Transaction, TransactionType } from "@/types";

describe("Milestone 1 Adversarial Challenger 2: Deep Stress-Testing State Transitions & Associations", () => {
  let mockGoalStore: Record<string, number>;
  let mockWalletStore: Record<string, number>;
  let mockDbTransactions: Record<string, any>;

  const BASELINE_GOAL_1 = 10000000;
  const BASELINE_GOAL_2 = 25000000;
  const BASELINE_GOAL_3 = 5000000;

  // The stores are live views over the shared fake Supabase (reset before every test in setup.ts).
  function tableView(table: string, valueCol: string): Record<string, any> {
    return new Proxy({} as Record<string, any>, {
      get: (_t, key) => (fakeSupabase.tables[table] as any[]).find((r) => r.id === key)?.[valueCol],
      set: (_t, key, value) => {
        const row = (fakeSupabase.tables[table] as any[]).find((r) => r.id === key);
        if (row) row[valueCol] = value;
        return true;
      },
    });
  }

  beforeEach(() => {
    fakeSupabase.tables.goals = [
      { id: "g1", name: "G1", target_amount: 1, current_amount: BASELINE_GOAL_1, wallet_id: null },
      { id: "g2", name: "G2", target_amount: 1, current_amount: BASELINE_GOAL_2, wallet_id: null },
      { id: "g3", name: "G3", target_amount: 1, current_amount: BASELINE_GOAL_3, wallet_id: null },
    ];
    fakeSupabase.tables.wallets = [
      { id: "w-alpha", name: "Alpha", type: "BANK", balance: 50000000, goal_ids: [], is_archived: false },
      { id: "w-beta", name: "Beta", type: "BANK", balance: 30000000, goal_ids: [], is_archived: false },
    ];
    fakeSupabase.tables.transactions = [];

    mockGoalStore = tableView("goals", "current_amount");
    mockWalletStore = tableView("wallets", "balance");
    mockDbTransactions = new Proxy({} as Record<string, any>, {
      get: (_t, key) => (fakeSupabase.tables.transactions as any[]).find((r) => r.id === key),
    });
  });

  // Helper to install a realistic Supabase mock capturing updates
  function setupSupabaseMock() {
    // The shared in-memory fake (installed in setup.ts) is the database; nothing to mock here.
    return { mockRestore() {} };
  }

  // =========================================================================
  // Dimension 1: Type Toggles (INCOME <-> EXPENSE <-> TRANSFER)
  // =========================================================================
  describe("Dimension 1: Deep Type Toggles", () => {
    it("1.1: INCOME requesting a goal stays unlinked, and toggling to EXPENSE does not link it", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "INCOME",
        amount: 1000000,
        category: "Bonus",
        description: "Initial income",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });

      expect(created.goal_id).toBeNull();
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      // Toggle to EXPENSE with same amount
      const updated = await updateTransaction({
        id: created.id,
        type: "EXPENSE",
      });

      expect(updated.type).toBe("EXPENSE");
      expect(updated.goal_id).toBeNull();
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      fromSpy.mockRestore();
    });

    it("1.2: toggles linked EXPENSE to INCOME with identical amount (reverses -amount and unlinks)", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 2500000,
        category: "Gadget",
        description: "Initial expense",
        wallet_id: "w-alpha",
        goal_id: "g2",
      });

      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 2500000);

      // Toggle to INCOME with same amount
      const updated = await updateTransaction({
        id: created.id,
        type: "INCOME",
      });

      expect(updated.type).toBe("INCOME");
      // Old: +2,500,000, New: 0 => Delta = -2,500,000
      expect(updated.goal_id).toBeNull();
      expect(mockDbTransactions[created.id].goal_id).toBeNull();
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2);

      fromSpy.mockRestore();
    });

    it("1.3: toggles INCOME to EXPENSE with concurrent amount alteration", async () => {
      const fromSpy = setupSupabaseMock();

      // Start: INCOME 500,000 on g1
      const created = await createTransaction({
        type: "INCOME",
        amount: 500000,
        category: "Freelance",
        description: "Freelance work",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      // Toggle to EXPENSE 1,200,000 and link g1
      // Old: 0, New: +1,200,000 => Delta = +1,200,000
      await updateTransaction({
        id: created.id,
        type: "EXPENSE",
        amount: 1200000,
        goal_id: "g1",
      });

      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 1200000);

      fromSpy.mockRestore();
    });

    it("1.4: toggles EXPENSE to INCOME with concurrent amount decrease", async () => {
      const fromSpy = setupSupabaseMock();

      // Start: EXPENSE 2,000,000 on g3
      const created = await createTransaction({
        type: "EXPENSE",
        amount: 2000000,
        category: "Darurat",
        description: "Dana darurat spent",
        wallet_id: "w-alpha",
        goal_id: "g3",
      });
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3 + 2000000);

      // Toggle to INCOME 800,000
      // Old: +2,000,000, New: 0 => Delta = -2,000,000
      const updated = await updateTransaction({
        id: created.id,
        type: "INCOME",
        amount: 800000,
      });

      expect(updated.goal_id).toBeNull();
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      fromSpy.mockRestore();
    });

    it("1.5: toggles between TRANSFER and INCOME/EXPENSE correctly", async () => {
      const fromSpy = setupSupabaseMock();

      // EXPENSE 1,000,000 on g1
      const created = await createTransaction({
        type: "EXPENSE",
        amount: 1000000,
        category: "Test",
        description: "Test",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 1000000);

      // Toggle to TRANSFER: contribution becomes 0 => reverses the +1,000,000
      await updateTransaction({
        id: created.id,
        type: "TRANSFER",
        to_wallet_id: "w-beta", // a transfer needs a destination
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      // Toggle from TRANSFER to INCOME: still no goal effect
      await updateTransaction({
        id: created.id,
        type: "INCOME",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      // Toggle to EXPENSE 600,000 linked to g1
      await updateTransaction({
        id: created.id,
        type: "EXPENSE",
        amount: 600000,
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 600000);

      fromSpy.mockRestore();
    });

    it("1.6: rapid alternating polarity flips preserves exact algebraic state", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 750000,
        category: "Salary",
        description: "Rapid test",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });

      // Sequence: EXPENSE(750k) -> INCOME -> EXPENSE -> INCOME -> EXPENSE -> INCOME, always requesting g1
      for (let i = 0; i < 5; i++) {
        const nextType: TransactionType = i % 2 === 0 ? "INCOME" : "EXPENSE";
        await updateTransaction({
          id: created.id,
          type: nextType,
          goal_id: "g1",
        });

        const expectedContribution = nextType === "EXPENSE" ? 750000 : 0;
        expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + expectedContribution);
      }

      fromSpy.mockRestore();
    });
  });

  // =========================================================================
  // Dimension 2: Goal Switching with Concurrent Amount and Type Modifications
  // =========================================================================
  describe("Dimension 2: Goal Switching with Concurrent Modifications", () => {
    it("2.1: switches from Goal A to Goal B with same amount and type", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 1500000,
        category: "Bonus",
        description: "Bonus switch test",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });

      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 1500000);
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2);

      // Switch to g2
      const updated = await updateTransaction({
        id: created.id,
        goal_id: "g2",
      });

      expect(updated.goal_id).toBe("g2");
      // g1 should be back to baseline, g2 should have +1,500,000
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 1500000);

      fromSpy.mockRestore();
    });

    it("2.2: INCOME requesting Goal A becomes EXPENSE on B with modified amount, A never moves", async () => {
      const fromSpy = setupSupabaseMock();

      // Created: INCOME 800,000 on g1
      const created = await createTransaction({
        type: "INCOME",
        amount: 800000,
        category: "Reward",
        description: "Initial",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2);

      // Update: EXPENSE 1,400,000 on g2
      await updateTransaction({
        id: created.id,
        goal_id: "g2",
        type: "EXPENSE",
        amount: 1400000,
      });

      // g1 untouched
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      // g2 credited by 1,400,000
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 1400000);

      fromSpy.mockRestore();
    });

    it("2.3: EXPENSE on A turned into INCOME requesting B reverses A, unlinks, and never moves B", async () => {
      const fromSpy = setupSupabaseMock();

      // Created: EXPENSE 500,000 on g2
      const created = await createTransaction({
        type: "EXPENSE",
        amount: 500000,
        category: "Ticket",
        description: "Flight ticket",
        wallet_id: "w-alpha",
        goal_id: "g2",
      });
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 500000);
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      // Update: INCOME 2,000,000 requesting g3
      const updated = await updateTransaction({
        id: created.id,
        goal_id: "g3",
        type: "INCOME",
        amount: 2000000,
      });

      // g2 reversed (-500k back to baseline)
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2);
      // g3 untouched
      expect(updated.goal_id).toBeNull();
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      fromSpy.mockRestore();
    });

    it("2.4: 3-way circular rotation across goals preserves aggregate net balance", async () => {
      const fromSpy = setupSupabaseMock();

      const initialTotal = mockGoalStore.g1 + mockGoalStore.g2 + mockGoalStore.g3;

      // 3 transactions on g1, g2, g3
      const tx1 = await createTransaction({
        type: "EXPENSE",
        amount: 1000000,
        category: "T1",
        description: "T1",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      const tx2 = await createTransaction({
        type: "EXPENSE",
        amount: 500000,
        category: "T2",
        description: "T2",
        wallet_id: "w-alpha",
        goal_id: "g2",
      });
      const tx3 = await createTransaction({
        type: "EXPENSE",
        amount: 300000,
        category: "T3",
        description: "T3",
        wallet_id: "w-alpha",
        goal_id: "g3",
      });

      const totalAfterCreate = mockGoalStore.g1 + mockGoalStore.g2 + mockGoalStore.g3;
      expect(totalAfterCreate).toBe(initialTotal + 1000000 + 500000 + 300000);

      // Rotate: tx1 (g1 -> g2), tx2 (g2 -> g3), tx3 (g3 -> g1)
      await updateTransaction({ id: tx1.id, goal_id: "g2" });
      await updateTransaction({ id: tx2.id, goal_id: "g3" });
      await updateTransaction({ id: tx3.id, goal_id: "g1" });

      const totalAfterRotation = mockGoalStore.g1 + mockGoalStore.g2 + mockGoalStore.g3;
      // Invariant: sum across all goals MUST remain strictly identical!
      expect(totalAfterRotation).toBe(totalAfterCreate);

      // Check individual goals:
      // g1: baseline + tx3 (300k) = BASELINE_GOAL_1 + 300k
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 300000);
      // g2: baseline + tx1 (1000k) = BASELINE_GOAL_2 + 1000k
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 1000000);
      // g3: baseline + tx2 (500k) = BASELINE_GOAL_3 + 500k
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3 + 500000);

      fromSpy.mockRestore();
    });
  });

  // =========================================================================
  // Dimension 3: Unlinking and Re-linking Sequences
  // =========================================================================
  describe("Dimension 3: Unlinking and Re-linking Sequences", () => {
    it("3.1: unlinks goal via null, reverses contribution, then re-links to new goal", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 900000,
        category: "Bonus",
        description: "Unlink test",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 900000);

      // 1. Unlink by setting goal_id: null
      const unlinked = await updateTransaction({
        id: created.id,
        goal_id: null,
      });
      expect(unlinked.goal_id).toBeNull();
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1); // Reversal verified

      // 2. Re-link to g3 with EXPENSE 400,000
      const relinked = await updateTransaction({
        id: created.id,
        goal_id: "g3",
        type: "EXPENSE",
        amount: 400000,
      });
      expect(relinked.goal_id).toBe("g3");
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3 + 400000);

      fromSpy.mockRestore();
    });

    it("3.2: unlinks goal via empty string or 'none'", async () => {
      const fromSpy = setupSupabaseMock();

      const txA = await createTransaction({
        type: "EXPENSE",
        amount: 300000,
        category: "Test",
        description: "Empty str",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 300000);

      // Unlink with ""
      await updateTransaction({ id: txA.id, goal_id: "" });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      const txB = await createTransaction({
        type: "EXPENSE",
        amount: 200000,
        category: "Test",
        description: "None str",
        wallet_id: "w-alpha",
        goal_id: "g2",
      });
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 200000);

      // Unlink with "none"
      await updateTransaction({ id: txB.id, goal_id: "none" });
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2);

      fromSpy.mockRestore();
    });

    it("3.3: passing goal_id: undefined preserves existing goal attribution without unlinking", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 500000,
        category: "Salary",
        description: "Keep goal",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 500000);

      // Update only description, leaving goal_id undefined
      const updated = await updateTransaction({
        id: created.id,
        description: "Updated description only",
      });

      expect(updated.goal_id).toBe("g1");
      // Goal amount should still hold the +500,000 contribution
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 500000);

      fromSpy.mockRestore();
    });

    it("3.4: full cycle: Goal A -> Unlinked -> Goal C -> Unlinked -> Goal A returns exact baseline", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 1000000,
        category: "Salary",
        description: "Cycle",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 1000000);

      // Step 1: Unlink
      await updateTransaction({ id: created.id, goal_id: null });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      // Step 2: Link to g3
      await updateTransaction({ id: created.id, goal_id: "g3" });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3 + 1000000);

      // Step 3: Unlink from g3
      await updateTransaction({ id: created.id, goal_id: null });
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      // Step 4: Re-link to g1
      await updateTransaction({ id: created.id, goal_id: "g1" });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 1000000);
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      // Step 5: Delete transaction -> everything back to pristine baseline
      await deleteTransaction(created.id);
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);
      expect(mockGoalStore.g3).toBe(BASELINE_GOAL_3);

      fromSpy.mockRestore();
    });
  });

  // =========================================================================
  // Dimension 4: Resilience to Deleted / Missing Goal References
  // =========================================================================
  describe("Dimension 4: Missing or Removed Goal References", () => {
    it("4.1: deletes transaction whose attributed goal was removed from DB without throwing", async () => {
      const fromSpy = setupSupabaseMock();

      // Create transaction attributed to g1
      const created = await createTransaction({
        type: "EXPENSE",
        amount: 1000000,
        category: "Gift",
        description: "Disappearing goal",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });

      // Simulate external deletion of g1 from DB
      delete mockGoalStore.g1;

      const initialWalletBalance = mockWalletStore["w-alpha"];

      // Deleting transaction whose goal does not exist in DB
      let threwError = false;
      try {
        await deleteTransaction(created.id);
      } catch (e) {
        threwError = true;
      }

      expect(threwError).toBe(false);
      // Wallet balance must still be reversed safely! (EXPENSE reversed -> +1,000,000)
      expect(mockWalletStore["w-alpha"]).toBe(initialWalletBalance + 1000000);
      // Transaction must be purged from DB store
      expect(mockDbTransactions[created.id]).toBeUndefined();

      fromSpy.mockRestore();
    });

    it("4.2: updates transaction when previous goal was deleted but new goal exists", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 500000,
        category: "Gift",
        description: "Tx",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });

      // g1 deleted externally
      delete mockGoalStore.g1;

      // Switch to g2 which still exists
      let threwError = false;
      try {
        await updateTransaction({
          id: created.id,
          goal_id: "g2",
        });
      } catch (e) {
        threwError = true;
      }

      expect(threwError).toBe(false);
      // New goal g2 must receive the +500,000 attribution
      expect(mockGoalStore.g2).toBe(BASELINE_GOAL_2 + 500000);

      fromSpy.mockRestore();
    });

    it("4.3: gracefully handles updating to a non-existent goal ID", async () => {
      const fromSpy = setupSupabaseMock();

      const created = await createTransaction({
        type: "EXPENSE",
        amount: 500000,
        category: "Gift",
        description: "Tx",
        wallet_id: "w-alpha",
        goal_id: "g1",
      });
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1 + 500000);

      // Update to non-existent goal "g-ghost"
      let threwError = false;
      try {
        await updateTransaction({
          id: created.id,
          goal_id: "g-ghost",
        });
      } catch (e) {
        threwError = true;
      }

      expect(threwError).toBe(false);
      // Old goal g1 was reversed back to baseline
      expect(mockGoalStore.g1).toBe(BASELINE_GOAL_1);

      fromSpy.mockRestore();
    });
  });

  // =========================================================================
  // Dimension 5: Multi-Goal Associations and Edge Cases
  // =========================================================================
  describe("Dimension 5: Multi-Goal Associations, Boundaries & Stress Oracles", () => {
    it("5.1: connects wallet to multiple goals and correctly filters via getConnectedGoalsForWallet", () => {
      const testWallet: Wallet = {
        id: "w-multi",
        name: "Multi Wallet",
        type: "BANK",
        balance: 1000000,
        currency: "IDR",
        goal_ids: ["g1", "g2", "g3"],
      };

      const testGoals: Goal[] = [
        { id: "g1", name: "Goal 1", target_amount: 1000, current_amount: 0 },
        { id: "g2", name: "Goal 2", target_amount: 2000, current_amount: 0 },
        { id: "g3", name: "Goal 3", target_amount: 3000, current_amount: 0 },
        { id: "g4", name: "Goal 4", target_amount: 4000, current_amount: 0 },
      ];

      const connected = getConnectedGoalsForWallet("w-multi", testGoals, [testWallet]);
      expect(connected.map((g) => g.id)).toEqual(["g1", "g2", "g3"]);
      expect(connected.map((g) => g.id)).not.toContain("g4");
    });

    it("5.2: handles decimal cents and fractional numbers without NaN drift", () => {
      // Old: EXPENSE 1234.56, New: EXPENSE 2345.67
      const delta = calculateSameGoalDelta("EXPENSE", 1234.56, "EXPENSE", 2345.67, "g1");
      expect(Math.round(delta * 100) / 100).toBe(1111.11);

      const toggleDelta = calculateSameGoalDelta("EXPENSE", 1234.56, "INCOME", 1234.56, "g1");
      expect(Math.round(toggleDelta * 100) / 100).toBe(-1234.56);
    });

    it("5.3: handles non-positive and zero amount edge cases safely", () => {
      expect(calculateGoalContribution("EXPENSE", 0, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", -500, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", NaN, "g1")).toBe(0);
      // Note: calculateGoalContribution checks `isNaN || numAmount <= 0`, so Infinity yields Infinity
      expect(calculateGoalContribution("EXPENSE", Infinity, "g1")).toBe(Infinity);
    });

    it("5.4: 50-step random walk stress harness proving invariant closure", async () => {
      const fromSpy = setupSupabaseMock();

      const goals: Record<string, number> = {
        g1: 50000000,
        g2: 50000000,
        g3: 50000000,
      };

      // Set base goals in mock store
      mockGoalStore.g1 = goals.g1;
      mockGoalStore.g2 = goals.g2;
      mockGoalStore.g3 = goals.g3;

      // Track active simulated transactions locally
      interface SimTx {
        id: string;
        type: TransactionType;
        amount: number;
        goalId: string | null;
      }
      const activeTxs: SimTx[] = [];

      const goalKeys = ["g1", "g2", "g3", null];
      const types: TransactionType[] = ["INCOME", "EXPENSE"];

      // Seed pseudo-random generator for deterministic replay
      let seed = 42;
      function pseudoRandom() {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      }

      function choose<T>(arr: T[]): T {
        return arr[Math.floor(pseudoRandom() * arr.length)];
      }

      for (let step = 0; step < 50; step++) {
        const action = activeTxs.length < 3 ? "CREATE" : choose(["CREATE", "UPDATE", "UPDATE_TYPE", "UPDATE_GOAL", "DELETE"]);

        if (action === "CREATE") {
          const type = choose(types);
          const amount = Math.floor(pseudoRandom() * 50 + 1) * 10000; // 10,000 to 500,000
          const goalId = choose(goalKeys);

          const tx = await createTransaction({
            type,
            amount,
            category: "Sim",
            description: `Sim step ${step}`,
            wallet_id: "w-alpha",
            goal_id: goalId,
          });

          // Only an expense keeps its goal link
          activeTxs.push({ id: tx.id, type, amount, goalId: type === "EXPENSE" ? goalId : null });
        } else if (action === "UPDATE") {
          const tx = choose(activeTxs);
          const newAmount = Math.floor(pseudoRandom() * 50 + 1) * 10000;
          await updateTransaction({
            id: tx.id,
            amount: newAmount,
          });
          tx.amount = newAmount;
        } else if (action === "UPDATE_TYPE") {
          const tx = choose(activeTxs);
          const newType: TransactionType = tx.type === "INCOME" ? "EXPENSE" : "INCOME";
          await updateTransaction({
            id: tx.id,
            type: newType,
          });
          tx.type = newType;
          if (newType !== "EXPENSE") tx.goalId = null;
        } else if (action === "UPDATE_GOAL") {
          const tx = choose(activeTxs);
          const newGoalId = choose(goalKeys);
          await updateTransaction({
            id: tx.id,
            goal_id: newGoalId,
          });
          tx.goalId = tx.type === "EXPENSE" ? newGoalId : null;
        } else if (action === "DELETE") {
          const txIdx = Math.floor(pseudoRandom() * activeTxs.length);
          const tx = activeTxs[txIdx];
          await deleteTransaction(tx.id);
          activeTxs.splice(txIdx, 1);
        }

        // Oracle Verification:
        // Expected goal amount = Initial baseline + sum of all active transactions on that goal
        for (const gId of ["g1", "g2", "g3"]) {
          const expectedSum = activeTxs
            .filter((t) => t.goalId === gId)
            .reduce((sum, t) => sum + t.amount, 0); // only expenses carry a goalId

          expect(mockGoalStore[gId]).toBe(goals[gId] + expectedSum);
        }
        for (const t of activeTxs) {
          expect(mockDbTransactions[t.id].goal_id).toBe(t.goalId);
        }
      }

      // Cleanup remaining transactions to verify complete return to baseline
      while (activeTxs.length > 0) {
        const tx = activeTxs.pop()!;
        await deleteTransaction(tx.id);
      }

      expect(mockGoalStore.g1).toBe(goals.g1);
      expect(mockGoalStore.g2).toBe(goals.g2);
      expect(mockGoalStore.g3).toBe(goals.g3);

      fromSpy.mockRestore();
    });
  });
});
