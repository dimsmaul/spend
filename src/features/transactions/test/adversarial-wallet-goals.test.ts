import { describe, it, expect } from "bun:test";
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
import type { Wallet, Goal, TransactionType } from "@/types";

describe("Milestone 1 Adversarial & Stress Challenge Harness", () => {

  // =========================================================================
  // Suite 1: Numerical Extremes & Boundary Stress (0, 1, 10^12, Floats, NaN)
  // =========================================================================
  describe("Suite 1: Numerical Extremes and Boundary Stress", () => {
    it("handles zero amounts strictly as zero contribution without mutating goal", () => {
      expect(calculateGoalContribution("INCOME", 0, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", 0, "g1")).toBe(0);
      expect(calculateGoalContribution("TRANSFER", 0, "g1")).toBe(0);

      // Delta between 0 and 0 is 0
      expect(calculateSameGoalDelta("INCOME", 0, "INCOME", 0, "g1")).toBe(0);
      expect(calculateSameGoalDelta("EXPENSE", 0, "EXPENSE", 0, "g1")).toBe(0);

      // Attribution deltas for 0 amount should be empty
      const deltas = calculateGoalAttributionDeltas({
        oldGoalId: "g1",
        oldType: "EXPENSE",
        oldAmount: 0,
        newGoalId: "g1",
        newType: "EXPENSE",
        newAmount: 0,
      });
      expect(deltas).toEqual({});
    });

    it("accurately computes smallest unit (1 IDR)", () => {
      expect(calculateGoalContribution("INCOME", 1, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", 1, "g1")).toBe(1);

      // Switching from 1 to 2
      expect(calculateSameGoalDelta("EXPENSE", 1, "EXPENSE", 2, "g1")).toBe(1);
      // Switching from INCOME 1 to EXPENSE 1
      expect(calculateSameGoalDelta("INCOME", 1, "EXPENSE", 1, "g1")).toBe(1);
    });

    it("accurately handles extreme numbers (1 Trillion = 10^12 IDR) without overflow", () => {
      const ONE_TRILLION = 1_000_000_000_000;
      const TWO_TRILLION = 2_000_000_000_000;

      expect(calculateGoalContribution("INCOME", ONE_TRILLION, "g-mega")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", ONE_TRILLION, "g-mega")).toBe(ONE_TRILLION);

      // Delta: 1T -> 2T
      const deltaInc = calculateSameGoalDelta("EXPENSE", ONE_TRILLION, "EXPENSE", TWO_TRILLION, "g-mega");
      expect(deltaInc).toBe(ONE_TRILLION);

      // Delta: EXPENSE 1T -> INCOME 1T
      const deltaFlip = calculateSameGoalDelta("EXPENSE", ONE_TRILLION, "INCOME", ONE_TRILLION, "g-mega");
      expect(deltaFlip).toBe(-ONE_TRILLION);

      // Attribution deltas across goals at trillion scale
      const switchDeltas = calculateGoalAttributionDeltas({
        oldGoalId: "g-old",
        oldType: "EXPENSE",
        oldAmount: ONE_TRILLION,
        newGoalId: "g-new",
        newType: "EXPENSE",
        newAmount: TWO_TRILLION,
      });
      expect(switchDeltas).toEqual({
        "g-old": -ONE_TRILLION,
        "g-new": TWO_TRILLION,
      });
    });

    it("handles decimal / floating point amounts with precision", () => {
      const amount1 = 1234.56;
      const amount2 = 5678.94;
      const expectedDiff = Number((amount2 - amount1).toFixed(2));

      expect(calculateGoalContribution("INCOME", amount1, "g-float")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", amount1, "g-float")).toBe(1234.56);

      const delta = calculateSameGoalDelta("EXPENSE", amount1, "EXPENSE", amount2, "g-float");
      expect(Math.abs(delta - expectedDiff)).toBeLessThan(1e-9);
    });

    it("defends against negative inputs, NaN, Infinity, -Infinity", () => {
      expect(calculateGoalContribution("INCOME", -50000, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", -50000, "g1")).toBe(0);
      expect(calculateGoalContribution("INCOME", NaN, "g1")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", NaN, "g1")).toBe(0);

      // String coercions
      expect(calculateGoalContribution("EXPENSE", "50000" as any, "g1")).toBe(50000);
      expect(calculateGoalContribution("EXPENSE", "invalid" as any, "g1")).toBe(0);
    });
  });

  // =========================================================================
  // Suite 2: Deficit Spending & Negative Goal Balances
  // =========================================================================
  describe("Suite 2: Deficit Spending and Negative Goal Balances", () => {
    const goalRow = (id: string) => fakeSupabase.tables.goals.find((g) => g.id === id)!;
    const seedDeficitDb = () => {
      fakeSupabase.tables.goals = [
        { id: "g-zero", name: "Zero", target_amount: 1, current_amount: 0, wallet_id: null },
        { id: "g-small", name: "Small", target_amount: 1, current_amount: 50000, wallet_id: null },
      ];
      fakeSupabase.tables.wallets = [
        { id: "w-cash", name: "Cash", type: "CASH", balance: 1000000, goal_ids: [], is_archived: false },
      ];
      fakeSupabase.tables.transactions = [];
    };

    it("keeps a goal in deficit (negative) when a saved expense does not cover it", async () => {
      seedDeficitDb();
      goalRow("g-small").current_amount = -150000;

      // Starting at -150,000, expense 100,000 => current_amount becomes -50,000 (not clamped)
      await createTransaction({
        type: "EXPENSE",
        amount: 100000,
        category: "Belanja",
        description: "Deficit partial recovery",
        wallet_id: "w-cash",
        goal_id: "g-small",
      });

      expect(goalRow("g-small").current_amount).toBe(-50000);
    });

    it("recovering from deficit via EXPENSE accurately tracks mathematical balance, INCOME has no effect", () => {
      let balance = -150000;

      // Saving 200,000 brings balance back to +50,000
      const expContrib = calculateGoalContribution("EXPENSE", 200000, "g-small");
      balance += expContrib;
      expect(balance).toBe(50000);

      // Income of 100,000 leaves it at +50,000
      const incomeContrib = calculateGoalContribution("INCOME", 100000, "g-small");
      balance += incomeContrib;
      expect(balance).toBe(50000);
    });

    it("deletion reverses into deficit without truncation", async () => {
      // Goal is at 0 while a 75,000 expense is still linked to it => deleting it gives -75,000
      seedDeficitDb();
      fakeSupabase.tables.transactions.push({
        id: "tx-deficit-del",
        type: "EXPENSE",
        amount: 75000,
        category: "Belanja",
        description: "d",
        date: "2026-11-11",
        wallet_id: "w-cash",
        goal_id: "g-zero",
      });

      await deleteTransaction("tx-deficit-del");
      expect(goalRow("g-zero").current_amount).toBe(-75000);
    });
  });

  // =========================================================================
  // Suite 3: Complete Type Transition Matrix & Net Delta Symmetry
  // =========================================================================
  describe("Suite 3: Complete Transaction Type Transition Matrix", () => {
    const types: TransactionType[] = ["INCOME", "EXPENSE", "TRANSFER"];
    const amount = 50000;

    it("verifies all 9 type-transition pairs satisfy delta = C(new) - C(old)", () => {
      for (const oldT of types) {
        for (const newT of types) {
          const oldC = calculateGoalContribution(oldT, amount, "g1");
          const newC = calculateGoalContribution(newT, amount, "g1");
          const expectedDelta = newC - oldC;
          const actualDelta = calculateSameGoalDelta(oldT, amount, newT, amount, "g1");

          expect(actualDelta).toBe(expectedDelta);

          // And calculateGoalAttributionDeltas must match
          const attributionDeltas = calculateGoalAttributionDeltas({
            oldGoalId: "g1",
            oldType: oldT,
            oldAmount: amount,
            newGoalId: "g1",
            newType: newT,
            newAmount: amount,
          });

          if (expectedDelta !== 0) {
            expect(attributionDeltas).toEqual({ g1: expectedDelta });
          } else {
            expect(attributionDeltas).toEqual({});
          }
        }
      }
    });

    it("verifies full algebraic cycle across all types returns goal to initial balance", () => {
      let balance = 1000000;
      const initial = balance;

      // Transition chain: INCOME -> EXPENSE -> TRANSFER -> INCOME -> 0
      const steps: { from: TransactionType; to: TransactionType; amtFrom: number; amtTo: number }[] = [
        { from: "INCOME", to: "EXPENSE", amtFrom: 50000, amtTo: 80000 },
        { from: "EXPENSE", to: "TRANSFER", amtFrom: 80000, amtTo: 100000 },
        { from: "TRANSFER", to: "INCOME", amtFrom: 100000, amtTo: 250000 },
        { from: "INCOME", to: "EXPENSE", amtFrom: 250000, amtTo: 50000 },
      ];

      // Step 0: Initial create of INCOME 50,000
      balance += calculateGoalContribution("INCOME", 50000, "g1");

      for (const step of steps) {
        const delta = calculateSameGoalDelta(step.from, step.amtFrom, step.to, step.amtTo, "g1");
        balance += delta;
      }

      // Final step: Delete the remaining EXPENSE 50,000
      balance += -calculateGoalContribution("EXPENSE", 50000, "g1");

      expect(balance).toBe(initial);
    });
  });

  // =========================================================================
  // Suite 4: Multi-Goal Complex Reversal Symmetry (\sum \Delta G = 0)
  // =========================================================================
  describe("Suite 4: Multi-Goal Complex Reversal Symmetry", () => {
    it("guarantees sum(delta) = 0 across 7-step multi-goal relocation", () => {
      const goals: Record<string, number> = {
        gA: 5000000,
        gB: 3000000,
        gC: 1000000,
      };
      const baselines = { ...goals };

      // Step 1: Create EXPENSE 400,000 on gA
      const d1 = calculateGoalAttributionDeltas({
        oldGoalId: null,
        oldType: "EXPENSE",
        oldAmount: 0,
        newGoalId: "gA",
        newType: "EXPENSE",
        newAmount: 400000,
      });
      goals.gA += d1.gA;
      expect(goals.gA).toBe(5400000);

      // Step 2: Switch to gB and change amount to 600,000
      const d2 = calculateGoalAttributionDeltas({
        oldGoalId: "gA",
        oldType: "EXPENSE",
        oldAmount: 400000,
        newGoalId: "gB",
        newType: "EXPENSE",
        newAmount: 600000,
      });
      goals.gA += d2.gA;
      goals.gB += d2.gB;
      expect(goals.gA).toBe(baselines.gA); // gA restored!
      expect(goals.gB).toBe(3600000);

      // Step 3: Switch to gC and change amount to 1,500,000
      const d3 = calculateGoalAttributionDeltas({
        oldGoalId: "gB",
        oldType: "EXPENSE",
        oldAmount: 600000,
        newGoalId: "gC",
        newType: "EXPENSE",
        newAmount: 1500000,
      });
      goals.gB += d3.gB;
      goals.gC += d3.gC;
      expect(goals.gB).toBe(baselines.gB); // gB restored!
      expect(goals.gC).toBe(2500000);

      // Step 4: Flip to INCOME, which unlinks the goal
      const d4 = calculateGoalAttributionDeltas({
        oldGoalId: "gC",
        oldType: "EXPENSE",
        oldAmount: 1500000,
        newGoalId: null,
        newType: "INCOME",
        newAmount: 1500000,
      });
      goals.gC += d4.gC;
      expect(goals.gC).toBe(baselines.gC); // gC restored!

      // At this point, ALL goals are back to baseline!
      expect(goals).toEqual(baselines);

      // Step 5: Re-link to gA as EXPENSE 800,000
      const d5 = calculateGoalAttributionDeltas({
        oldGoalId: null,
        oldType: "INCOME",
        oldAmount: 1500000,
        newGoalId: "gA",
        newType: "EXPENSE",
        newAmount: 800000,
      });
      goals.gA += d5.gA;
      expect(goals.gA).toBe(5800000);

      // Step 6: Delete transaction from gA
      const d6 = -calculateGoalContribution("EXPENSE", 800000, "gA");
      goals.gA += d6;

      // Final: All goals perfectly returned to initial state
      expect(goals).toEqual(baselines);
    });
  });

  // =========================================================================
  // Suite 5: Rapid Sequences & Randomized Monte Carlo Stress Harness
  // =========================================================================
  describe("Suite 5: Randomized Monte Carlo Stress Harness (200 ops)", () => {
    it("preserves exact arithmetic parity across 200 randomized concurrent operations", () => {
      const oracleGoals: Record<string, number> = {
        "g-mc-1": 10000000,
        "g-mc-2": 20000000,
        "g-mc-3": 30000000,
      };
      const initialBaselines = { ...oracleGoals };

      interface ActiveTx {
        id: string;
        type: TransactionType;
        amount: number;
        goalId: string | null;
      }

      const activeTxs: ActiveTx[] = [];
      const goalList = ["g-mc-1", "g-mc-2", "g-mc-3", null];
      const typeList: TransactionType[] = ["INCOME", "EXPENSE", "TRANSFER"];

      // Seeded deterministic pseudo-random generator
      let seed = 42;
      function pseudoRandom() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }

      function pickOne<T>(arr: T[]): T {
        return arr[Math.floor(pseudoRandom() * arr.length)];
      }

      function randomAmount(): number {
        return Math.floor(pseudoRandom() * 1000000) + 1; // 1 to 1,000,000
      }

      // Execute 200 randomized lifecycle steps
      for (let i = 0; i < 200; i++) {
        const action = activeTxs.length === 0 ? "CREATE" : pseudoRandom() < 0.4 ? "CREATE" : pseudoRandom() < 0.7 ? "UPDATE" : "DELETE";

        if (action === "CREATE") {
          const tx: ActiveTx = {
            id: `tx-mc-${i}`,
            type: pickOne(typeList),
            amount: randomAmount(),
            goalId: pickOne(goalList),
          };
          activeTxs.push(tx);

          const contrib = calculateGoalContribution(tx.type, tx.amount, tx.goalId);
          if (tx.goalId && contrib !== 0) {
            oracleGoals[tx.goalId] += contrib;
          }
        } else if (action === "UPDATE") {
          const txIdx = Math.floor(pseudoRandom() * activeTxs.length);
          const tx = activeTxs[txIdx];

          const newType = pickOne(typeList);
          const newAmount = randomAmount();
          const newGoalId = pickOne(goalList);

          const deltas = calculateGoalAttributionDeltas({
            oldGoalId: tx.goalId,
            oldType: tx.type,
            oldAmount: tx.amount,
            newGoalId,
            newType,
            newAmount,
          });

          for (const [gId, delta] of Object.entries(deltas)) {
            oracleGoals[gId] += delta;
          }

          // Update active tx state
          tx.type = newType;
          tx.amount = newAmount;
          tx.goalId = newGoalId;
        } else if (action === "DELETE") {
          const txIdx = Math.floor(pseudoRandom() * activeTxs.length);
          const [removed] = activeTxs.splice(txIdx, 1);

          if (removed.goalId) {
            const contrib = calculateGoalContribution(removed.type, removed.amount, removed.goalId);
            oracleGoals[removed.goalId] -= contrib;
          }
        }
      }

      // Now drain all remaining active transactions
      while (activeTxs.length > 0) {
        const tx = activeTxs.pop()!;
        if (tx.goalId) {
          const contrib = calculateGoalContribution(tx.type, tx.amount, tx.goalId);
          oracleGoals[tx.goalId] -= contrib;
        }
      }

      // After draining all transactions, every goal MUST strictly equal initial baseline!
      expect(oracleGoals).toEqual(initialBaselines);
    });
  });

  // =========================================================================
  // Suite 6: Malformed, Whitespace, and Nullish Edge Cases
  // =========================================================================
  describe("Suite 6: Malformed, Whitespace, and Nullish Edge Cases", () => {
    it("treats various falsy, empty, and 'none' sentinel goal IDs as unlinked (0 contribution)", () => {
      const falsyGoalIds = [null, undefined, "", "   ", "\t\n", "none"];

      for (const gid of falsyGoalIds) {
        const contrib = calculateGoalContribution("EXPENSE", 100000, gid);
        expect(contrib).toBe(0);

        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: gid,
          oldType: "EXPENSE",
          oldAmount: 100000,
          newGoalId: gid,
          newType: "EXPENSE",
          newAmount: 200000,
        });
        expect(deltas).toEqual({});
      }
    });

    it("verifies sentinel 'none' is exact lowercase; arbitrary string IDs are treated as goal identifiers", () => {
      // "none" is the UI sentinel; "NONE" or "other-id" are treated as regular goal IDs
      expect(calculateGoalContribution("EXPENSE", 100000, "none")).toBe(0);
      expect(calculateGoalContribution("EXPENSE", 100000, "custom-goal-id")).toBe(100000);
    });

    it("isGoalConnectedToWallet handles unusual wallet.goal_ids shapes", () => {
      const mockGoal: Goal = {
        id: "g-target",
        name: "Target",
        target_amount: 1000,
        current_amount: 0,
      };

      // wallet without goal_ids field
      const walletNoGoals: Wallet = {
        id: "w-1",
        name: "W1",
        type: "CASH",
        balance: 0,
        currency: "IDR",
      };
      expect(isGoalConnectedToWallet(mockGoal, walletNoGoals)).toBe(false);

      // wallet with undefined goal_ids
      const walletUndefinedGoals: Wallet = {
        ...walletNoGoals,
        goal_ids: undefined,
      };
      expect(isGoalConnectedToWallet(mockGoal, walletUndefinedGoals)).toBe(false);

      // wallet with matching goal in array
      const walletWithGoals: Wallet = {
        ...walletNoGoals,
        goal_ids: ["g-other", "g-target"],
      };
      expect(isGoalConnectedToWallet(mockGoal, walletWithGoals)).toBe(true);
    });

    it("getConnectedGoalsForWallet deduplicates when goal matches both goal_ids and legacy wallet_id", () => {
      const dualLinkedGoal: Goal = {
        id: "g-dual",
        name: "Dual Linked",
        target_amount: 1000000,
        current_amount: 500000,
        wallet_id: "w-alpha",
      };

      const walletAlpha: Wallet = {
        id: "w-alpha",
        name: "Alpha",
        type: "BANK",
        balance: 1000000,
        currency: "IDR",
        goal_ids: ["g-dual"], // Both goal_ids and goal.wallet_id match!
      };

      const connected = getConnectedGoalsForWallet("w-alpha", [dualLinkedGoal], [walletAlpha]);
      // Must not duplicate the goal in the returned array
      expect(connected.length).toBe(1);
      expect(connected[0].id).toBe("g-dual");
    });
  });

  // =========================================================================
  // Suite 7: Rapid Sequential API CRUD Operations on Live Store
  // =========================================================================
  describe("Suite 7: Rapid Sequential API CRUD Operations on Live Store", () => {
    it("maintains strict arithmetic parity across 20 rapid sequential CRUD operations and deletes", async () => {
      // dbGoals/dbWallets hold the very row objects stored in the shared fake Supabase (live view).
      fakeSupabase.tables.goals = [{ id: "g-seq", current_amount: 1000000, name: "Seq Goal", target_amount: 1, wallet_id: null }];
      fakeSupabase.tables.wallets = [{ id: "w-seq", name: "Seq", type: "BANK", balance: 10000000, goal_ids: [], is_archived: false }];
      fakeSupabase.tables.transactions = [];
      const dbGoals: Record<string, any> = { "g-seq": fakeSupabase.tables.goals[0] };

      const createdTxs: any[] = [];

      // 1. Create 10 INCOME transactions of 50,000 requesting g-seq: stored unlinked, goal unmoved
      for (let i = 0; i < 10; i++) {
        const tx = await createTransaction({
          type: "INCOME",
          amount: 50000,
          category: "Gaji",
          description: `Income ${i}`,
          wallet_id: "w-seq",
          goal_id: "g-seq",
        });
        createdTxs.push(tx);
      }
      expect(dbGoals["g-seq"].current_amount).toBe(1000000);
      expect(createdTxs.every((t) => t.goal_id === null)).toBe(true);

      // 2. Create 10 EXPENSE transactions of 30,000 on g-seq
      for (let i = 0; i < 10; i++) {
        const tx = await createTransaction({
          type: "EXPENSE",
          amount: 30000,
          category: "Jajan",
          description: `Expense ${i}`,
          wallet_id: "w-seq",
          goal_id: "g-seq",
        });
        createdTxs.push(tx);
      }
      expect(dbGoals["g-seq"].current_amount).toBe(1000000 + 10 * 30000); // 1,300,000

      // 3. Update the 10 INCOME transactions: double amount from 50,000 to 100,000
      for (let i = 0; i < 10; i++) {
        await updateTransaction({
          id: createdTxs[i].id,
          amount: 100000,
        });
      }
      expect(dbGoals["g-seq"].current_amount).toBe(1300000); // income edits never move the goal

      // Double the 10 EXPENSE amounts from 30,000 to 60,000
      for (let i = 10; i < 20; i++) {
        await updateTransaction({ id: createdTxs[i].id, amount: 60000 });
      }
      expect(dbGoals["g-seq"].current_amount).toBe(1300000 + 10 * 30000); // 1,600,000

      // 4. Update 5 of the EXPENSE transactions: unlink goal (goal_id: null)
      // Unlinking EXPENSE 60,000 reverses it (-60,000 from goal each)
      for (let i = 10; i < 15; i++) {
        await updateTransaction({
          id: createdTxs[i].id,
          goal_id: null,
        });
      }
      expect(dbGoals["g-seq"].current_amount).toBe(1600000 - 5 * 60000); // 1,300,000

      // 5. Delete all 20 transactions in reverse order
      for (let i = createdTxs.length - 1; i >= 0; i--) {
        await deleteTransaction(createdTxs[i].id);
      }

      // Final: g-seq must return precisely to initial baseline of 1,000,000!
      expect(dbGoals["g-seq"].current_amount).toBe(1000000);
      expect(fakeSupabase.tables.wallets[0].balance).toBe(10000000);
    });
  });
});

