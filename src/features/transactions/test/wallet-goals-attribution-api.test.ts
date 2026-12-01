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
import type { Wallet, Goal } from "@/types";

// The database is the shared in-memory fake from setup.ts (reset before every test).
// This file previously asserted a localStorage/fake-data fallback; that fallback no longer exists,
// so the API suites below now assert real persistence and real errors.
describe("Milestone 1 Unit Tests: Wallet-Goals Association & Attribution Arithmetic", () => {
  // Test Fixtures
  const mockWalletA: Wallet = {
    id: "w-alpha",
    name: "Bank Mandiri",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    goal_ids: ["g-laptop", "g-vacation"],
  };

  const mockWalletB: Wallet = {
    id: "w-beta",
    name: "BCA Tabungan",
    type: "BANK",
    balance: 3000000,
    currency: "IDR",
    goal_ids: ["g-vacation"],
  };

  const mockWalletLegacy: Wallet = {
    id: "w-legacy",
    name: "Legacy Cash",
    type: "CASH",
    balance: 1000000,
    currency: "IDR",
    goal_ids: [],
  };

  const mockGoals: Goal[] = [
    {
      id: "g-laptop",
      name: "Beli Laptop",
      target_amount: 15000000,
      current_amount: 5000000,
      wallet_id: "w-alpha",
    },
    {
      id: "g-vacation",
      name: "Liburan",
      target_amount: 10000000,
      current_amount: 2000000,
      wallet_id: null, // Shared multi-wallet
    },
    {
      id: "g-emergency",
      name: "Dana Darurat",
      target_amount: 30000000,
      current_amount: 10000000,
      wallet_id: "w-legacy", // Legacy single-wallet binding
    },
    {
      id: "g-unconnected",
      name: "Target Lain",
      target_amount: 5000000,
      current_amount: 500000,
      wallet_id: null,
    },
  ];

  const BCA = "11111111-1111-1111-1111-111111111111";
  const MANDIRI = "22222222-2222-2222-2222-222222222222";
  const goalRow = (id: string) => fakeSupabase.tables.goals.find((g) => g.id === id)!;
  const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;

  // =========================================================================
  // Suite 1: Wallet-Goal Connection Helpers & Backward Compatibility (R1)
  // =========================================================================
  describe("Suite 1: Wallet-Goal Association Invariants (R1)", () => {
    it("returns true when goal.id is included in wallet.goal_ids", () => {
      expect(isGoalConnectedToWallet(mockGoals[0], mockWalletA)).toBe(true);
      expect(isGoalConnectedToWallet(mockGoals[1], mockWalletA)).toBe(true);
    });

    it("returns true for legacy single-wallet link (goal.wallet_id === wallet.id)", () => {
      // mockWalletLegacy has empty goal_ids, but g-emergency points to it
      expect(isGoalConnectedToWallet(mockGoals[2], mockWalletLegacy)).toBe(true);
    });

    it("returns false when neither goal_ids nor wallet_id match", () => {
      expect(isGoalConnectedToWallet(mockGoals[0], mockWalletB)).toBe(false);
      expect(isGoalConnectedToWallet(mockGoals[3], mockWalletA)).toBe(false);
    });

    it("handles null or undefined arguments safely without crashing", () => {
      expect(isGoalConnectedToWallet(null, mockWalletA)).toBe(false);
      expect(isGoalConnectedToWallet(mockGoals[0], null)).toBe(false);
      expect(isGoalConnectedToWallet(undefined, undefined)).toBe(false);
    });

    it("filters connected goals correctly via getConnectedGoalsForWallet", () => {
      const connectedToAlpha = getConnectedGoalsForWallet("w-alpha", mockGoals, [
        mockWalletA,
        mockWalletB,
        mockWalletLegacy,
      ]);
      const ids = connectedToAlpha.map((g) => g.id);
      expect(ids).toContain("g-laptop");
      expect(ids).toContain("g-vacation");
      expect(ids).not.toContain("g-emergency");
      expect(ids).not.toContain("g-unconnected");
    });

    it("supports shared goals across multiple wallets", () => {
      const connectedToA = getConnectedGoalsForWallet("w-alpha", mockGoals, [mockWalletA, mockWalletB]);
      const connectedToB = getConnectedGoalsForWallet("w-beta", mockGoals, [mockWalletA, mockWalletB]);

      expect(connectedToA.map((g) => g.id)).toContain("g-vacation");
      expect(connectedToB.map((g) => g.id)).toContain("g-vacation");
    });

    it("returns empty array when wallet has no connected goals or walletId is empty", () => {
      const emptyWallet: Wallet = {
        id: "w-empty",
        name: "Empty",
        type: "CASH",
        balance: 0,
        currency: "IDR",
        goal_ids: [],
      };
      expect(getConnectedGoalsForWallet("w-empty", mockGoals, [emptyWallet])).toEqual([]);
      expect(getConnectedGoalsForWallet("", mockGoals, [emptyWallet])).toEqual([]);
    });

    it("falls back to legacy goal.wallet_id when wallet is not present in wallets array", () => {
      const result = getConnectedGoalsForWallet("w-legacy", mockGoals, []);
      expect(result.map((g) => g.id)).toEqual(["g-emergency"]);
    });
  });

  // =========================================================================
  // Suite 2: updateWalletGoals API & Persistence (R1)
  // =========================================================================
  describe("Suite 2: updateWalletGoals API (R1)", () => {
    it("sanitizes, deduplicates, and persists wallet goal_ids", async () => {
      const result = await updateWalletGoals(BCA, ["g-laptop", "g-vacation", "g-laptop", "", "g-emergency"]);

      expect(result.goal_ids).toEqual(["g-laptop", "g-vacation", "g-emergency"]);
      expect(walletRow(BCA).goal_ids).toEqual(["g-laptop", "g-vacation", "g-emergency"]);
    });

    it("throws (no silent local fallback) when Supabase fails or the wallet does not exist", async () => {
      await expect(updateWalletGoals("missing-wallet", ["g1"])).rejects.toThrow("wallets.errors.notFound");

      fakeSupabase.failTable("wallets", "Network offline");
      await expect(updateWalletGoals(BCA, ["g1"])).rejects.toThrow("Network offline");
    });
  });

  // =========================================================================
  // Suite 3: Pure Math Functions (Contribution & Net Deltas) (R2)
  // =========================================================================
  describe("Suite 3: Pure Math Helpers for Goal Attribution (R2)", () => {
    describe("calculateGoalContribution", () => {
      it("returns 0 for INCOME even with valid goal_id", () => {
        expect(calculateGoalContribution("INCOME", 500000, "g1")).toBe(0);
      });

      it("returns +amount for EXPENSE with valid goal_id", () => {
        expect(calculateGoalContribution("EXPENSE", 300000, "g1")).toBe(300000);
      });

      it("returns 0 for TRANSFER even with goal_id", () => {
        expect(calculateGoalContribution("TRANSFER", 500000, "g1")).toBe(0);
      });

      it("returns 0 when goal_id is null, undefined, whitespace, or 'none'", () => {
        expect(calculateGoalContribution("EXPENSE", 500000, null)).toBe(0);
        expect(calculateGoalContribution("EXPENSE", 500000, undefined)).toBe(0);
        expect(calculateGoalContribution("EXPENSE", 500000, "")).toBe(0);
        expect(calculateGoalContribution("EXPENSE", 500000, "   ")).toBe(0);
        expect(calculateGoalContribution("EXPENSE", 500000, "none")).toBe(0);
      });

      it("returns 0 for non-positive or NaN amounts", () => {
        expect(calculateGoalContribution("EXPENSE", 0, "g1")).toBe(0);
        expect(calculateGoalContribution("EXPENSE", -100, "g1")).toBe(0);
        expect(calculateGoalContribution("EXPENSE", NaN, "g1")).toBe(0);
      });
    });

    describe("calculateSameGoalDelta", () => {
      it("returns zero net delta when INCOME amount increases", () => {
        expect(calculateSameGoalDelta("INCOME", 1000, "INCOME", 1500, "g1")).toBe(0);
      });

      it("returns zero net delta when INCOME amount decreases", () => {
        expect(calculateSameGoalDelta("INCOME", 1000, "INCOME", 700, "g1")).toBe(0);
      });

      it("calculates net delta when EXPENSE amount increases: C(new) - C(old)", () => {
        expect(calculateSameGoalDelta("EXPENSE", 200, "EXPENSE", 500, "g1")).toBe(300);
      });

      it("calculates net delta when EXPENSE amount decreases: C(new) - C(old)", () => {
        expect(calculateSameGoalDelta("EXPENSE", 500, "EXPENSE", 200, "g1")).toBe(-300);
      });

      it("calculates net delta when type flips from INCOME to EXPENSE", () => {
        expect(calculateSameGoalDelta("INCOME", 1000, "EXPENSE", 1000, "g1")).toBe(1000);
      });

      it("calculates net delta when type flips from EXPENSE to INCOME", () => {
        expect(calculateSameGoalDelta("EXPENSE", 1000, "INCOME", 1000, "g1")).toBe(-1000);
      });
    });

    describe("calculateGoalAttributionDeltas", () => {
      it("returns empty object when both old and new transactions are unattributed", () => {
        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: null,
          oldType: "EXPENSE",
          oldAmount: 100000,
          newGoalId: null,
          newType: "EXPENSE",
          newAmount: 200000,
        });
        expect(deltas).toEqual({});
      });

      it("calculates delta for same goal modification", () => {
        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: "g1",
          oldType: "EXPENSE",
          oldAmount: 1000000,
          newGoalId: "g1",
          newType: "EXPENSE",
          newAmount: 1500000,
        });
        expect(deltas).toEqual({ g1: 500000 });
      });

      it("reverses old goal when goal is unlinked (newGoalId is null or empty)", () => {
        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: "g1",
          oldType: "EXPENSE",
          oldAmount: 300000,
          newGoalId: null,
          newType: "EXPENSE",
          newAmount: 300000,
        });
        expect(deltas).toEqual({ g1: -300000 });
      });

      it("credits new goal when transaction is newly attributed (oldGoalId was null)", () => {
        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: null,
          oldType: "EXPENSE",
          oldAmount: 500000,
          newGoalId: "g2",
          newType: "EXPENSE",
          newAmount: 500000,
        });
        expect(deltas).toEqual({ g2: 500000 });
      });

      it("reverses old goal and credits/debits new goal when target goal is switched", () => {
        const deltas = calculateGoalAttributionDeltas({
          oldGoalId: "g1",
          oldType: "EXPENSE",
          oldAmount: 1000000,
          newGoalId: "g2",
          newType: "EXPENSE",
          newAmount: 500000,
        });
        expect(deltas).toEqual({
          g1: -1000000, // old goal contribution reversed
          g2: 500000, // new goal contribution applied
        });
      });
    });
  });

  // =========================================================================
  // Suite 4: Transaction CRUD Operations with Goal Progress (R2)
  // =========================================================================
  describe("Suite 4: Transaction CRUD Operations with Goal Attribution (R2)", () => {
    it("createTransaction without goal_id leaves all goal amounts unchanged", async () => {
      const tx = await createTransaction({
        type: "EXPENSE",
        amount: 50000,
        category: "Kuliner",
        description: "Kopi",
        wallet_id: BCA,
      });

      expect(tx.goal_id).toBeNull();
      expect(goalRow("g1").current_amount).toBe(18500000);
      expect(goalRow("g2").current_amount).toBe(4500000);
      expect(walletRow(BCA).balance).toBe(14500000 - 50000);
    });

    it("createTransaction with INCOME stays unlinked and does not move the goal", async () => {
      const tx = await createTransaction({
        type: "INCOME",
        amount: 2000000,
        category: "Gaji",
        description: "Bonus",
        wallet_id: BCA,
        goal_id: "g1",
      });

      expect(tx.goal_id).toBeNull();
      expect(fakeSupabase.tables.transactions.find((t) => t.id === tx.id)!.goal_id).toBeNull();
      expect(goalRow("g1").current_amount).toBe(18500000);
      expect(goalRow("g2").current_amount).toBe(4500000);
      expect(walletRow(BCA).balance).toBe(14500000 + 2000000);
    });

    it("createTransaction with EXPENSE increases target goal current_amount", async () => {
      await createTransaction({
        type: "EXPENSE",
        amount: 750000,
        category: "Liburan",
        description: "Tiket",
        wallet_id: MANDIRI,
        goal_id: "g2",
      });

      expect(goalRow("g2").current_amount).toBe(4500000 + 750000);
      expect(goalRow("g1").current_amount).toBe(18500000);
      expect(walletRow(MANDIRI).balance).toBe(8250000 - 750000);
    });

    it("updateTransaction adjusts target goal by net difference when amount changes on same goal", async () => {
      // Seed tx "2": EXPENSE 1,000,000 on g2. Raising it to 1,400,000 raises the goal by a further 400,000.
      await updateTransaction({ id: "2", amount: 1400000 });
      expect(goalRow("g2").current_amount).toBe(4500000 + 400000);
      expect(walletRow(MANDIRI).balance).toBe(8250000 - 400000);
    });

    it("updateTransaction unlinking goal reverses previous contribution", async () => {
      // Tx "2" contributed +1,000,000 to g2; unlinking takes it back.
      await updateTransaction({ id: "2", goal_id: null });
      expect(goalRow("g2").current_amount).toBe(4500000 - 1000000);
      expect(fakeSupabase.tables.transactions.find((t) => t.id === "2")!.goal_id).toBeNull();
    });

    it("deleteTransaction reverses contribution on target goal", async () => {
      // Deleting EXPENSE 1,000,000 reverses it: goal -1,000,000, wallet +1,000,000
      await deleteTransaction("2");
      expect(goalRow("g2").current_amount).toBe(4500000 - 1000000);
      expect(walletRow(MANDIRI).balance).toBe(8250000 + 1000000);
      expect(fakeSupabase.tables.transactions.some((t) => t.id === "2")).toBe(false);
    });

    it("updating or deleting a missing transaction fails/no-ops without touching goals", async () => {
      await expect(updateTransaction({ id: "nope", amount: 1 })).rejects.toThrow("not found");
      await deleteTransaction("nope");
      expect(goalRow("g2").current_amount).toBe(4500000);
    });
  });

  // =========================================================================
  // Suite 5: Lifecycle Algebraic Closure & Mathematical Invariants
  // =========================================================================
  describe("Suite 5: Lifecycle Algebraic Invariants", () => {
    it("guarantees sum(delta) = 0 across complete create -> edit -> switch -> delete lifecycle", () => {
      let g1 = 10000000;
      let g2 = 20000000;
      const baselineG1 = g1;
      const baselineG2 = g2;

      // 1. Create EXPENSE 2,000,000 on G1
      const delta1 = calculateGoalContribution("EXPENSE", 2000000, "g1");
      g1 += delta1;
      expect(g1).toBe(12000000);

      // 2. Edit amount to 3,500,000 on G1
      const delta2 = calculateSameGoalDelta("EXPENSE", 2000000, "EXPENSE", 3500000, "g1");
      g1 += delta2;
      expect(g1).toBe(13500000);

      // 3. Switch to G2 with EXPENSE 1,000,000
      const switchDeltas = calculateGoalAttributionDeltas({
        oldGoalId: "g1",
        oldType: "EXPENSE",
        oldAmount: 3500000,
        newGoalId: "g2",
        newType: "EXPENSE",
        newAmount: 1000000,
      });
      g1 += switchDeltas.g1;
      g2 += switchDeltas.g2;
      expect(g1).toBe(baselineG1);
      expect(g2).toBe(21000000);

      // 4. Delete transaction
      const deleteReversal = -calculateGoalContribution("EXPENSE", 1000000, "g2");
      g2 += deleteReversal;
      expect(g2).toBe(baselineG2);

      // Final invariant:
      expect(g1).toBe(baselineG1);
      expect(g2).toBe(baselineG2);
    });
  });
});
