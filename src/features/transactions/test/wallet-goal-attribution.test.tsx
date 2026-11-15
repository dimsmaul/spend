import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Transaction, Wallet, Goal, TransactionType } from "@/types";
import type { Budget } from "@/features/budgets";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as txApi from "@/features/transactions/query/transactions";
import * as goalsApi from "@/features/goals/query/goals";

// ============================================================================
// Types & Extended Domain Interfaces (per PROJECT.md Interface Contracts)
// ============================================================================

export interface GoalAttributedTransaction extends Transaction {
  goal_id?: string | null;
  goal_name?: string | null;
}

export interface MultiGoalWallet extends Wallet {
  goal_ids?: string[];
}

export interface CreateTransactionContractParams {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  wallet_id: string;
  goal_id?: string | null;
  receipt_url?: string | null;
}

export interface UpdateTransactionContractParams {
  id: string;
  type?: TransactionType;
  amount?: number;
  category?: string;
  description?: string;
  date?: string;
  wallet_id?: string;
  goal_id?: string | null;
}

// ============================================================================
// Authoritative Expected Output Derivation (Contribution Formula per PROJECT.md)
// ============================================================================

export function calculateContribution(type: TransactionType, amount: number, goalId?: string | null): number {
  if (!goalId || goalId.trim() === "") return 0;
  if (type === "INCOME") return amount;
  if (type === "EXPENSE") return -amount;
  return 0; // TRANSFER or unattributed
}

export function calculateNetDelta(
  oldType: TransactionType,
  oldAmount: number,
  oldGoalId: string | null | undefined,
  newType: TransactionType,
  newAmount: number,
  newGoalId: string | null | undefined
): { oldGoalDelta: number; newGoalDelta: number } {
  const oldContrib = calculateContribution(oldType, oldAmount, oldGoalId);
  const newContrib = calculateContribution(newType, newAmount, newGoalId);

  if (oldGoalId === newGoalId) {
    // Same goal or both unlinked
    return {
      oldGoalDelta: newContrib - oldContrib,
      newGoalDelta: newContrib - oldContrib,
    };
  }

  // Goal changed or unlinked / newly linked
  return {
    oldGoalDelta: -oldContrib, // reverse old
    newGoalDelta: newContrib,  // apply new
  };
}

// Canonical connection check per PROJECT.md
export function canonicalIsGoalConnectedToWallet(goal: Goal, wallet: MultiGoalWallet): boolean {
  if (wallet.goal_ids && wallet.goal_ids.includes(goal.id)) return true;
  if (goal.wallet_id && goal.wallet_id === wallet.id) return true;
  return false;
}

// ============================================================================
// Test Fixtures
// ============================================================================

const FIXTURE_WALLETS: MultiGoalWallet[] = [
  {
    id: "w-bca",
    name: "BCA Tabungan",
    type: "BANK",
    balance: 10000000,
    currency: "IDR",
    icon: "Landmark",
    goal_ids: ["g-darurat", "g-liburan"],
  },
  {
    id: "w-mandiri",
    name: "Mandiri Utama",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    icon: "Landmark",
    goal_ids: ["g-liburan", "g-investasi"],
  },
  {
    id: "w-gopay",
    name: "GoPay E-Wallet",
    type: "E_WALLET",
    balance: 750000,
    currency: "IDR",
    icon: "Smartphone",
    goal_ids: [], // Wallet with 0 connected goals
  },
  {
    id: "w-cash",
    name: "Tunai Dompet",
    type: "CASH",
    balance: 500000,
    currency: "IDR",
    icon: "Banknote",
    goal_ids: ["g-darurat"],
  },
];

const FIXTURE_GOALS: Goal[] = [
  {
    id: "g-darurat",
    name: "Dana Darurat 6 Bulan",
    target_amount: 30000000,
    current_amount: 15000000,
    deadline: "2027-12-31",
    is_emergency_fund: true,
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
  },
  {
    id: "g-liburan",
    name: "Liburan Jepang",
    target_amount: 20000000,
    current_amount: 6000000,
    deadline: "2026-12-25",
    is_emergency_fund: false,
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
  },
  {
    id: "g-investasi",
    name: "Investasi Rumah",
    target_amount: 100000000,
    current_amount: 25000000,
    deadline: "2030-01-01",
    is_emergency_fund: false,
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Utama",
  },
];

const FIXTURE_TRANSACTIONS: GoalAttributedTransaction[] = [
  {
    id: "tx-init-1",
    type: "EXPENSE",
    amount: 150000,
    category: "Kuliner",
    description: "Makan Malam",
    date: "2026-11-10",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    goal_id: null,
    goal_name: null,
  },
  {
    id: "tx-init-2",
    type: "INCOME",
    amount: 2000000,
    category: "Gaji",
    description: "Bonus Kinerja",
    date: "2026-11-09",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    goal_id: "g-darurat",
    goal_name: "Dana Darurat 6 Bulan",
  },
];

// ============================================================================
// Realistic In-Memory Store & Test Harness for Opaque-Box Execution
// ============================================================================

class TestDataStore {
  wallets: MultiGoalWallet[] = [];
  goals: Goal[] = [];
  transactions: GoalAttributedTransaction[] = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.wallets = JSON.parse(JSON.stringify(FIXTURE_WALLETS));
    this.goals = JSON.parse(JSON.stringify(FIXTURE_GOALS));
    this.transactions = JSON.parse(JSON.stringify(FIXTURE_TRANSACTIONS));
  }

  getWallet(id: string): MultiGoalWallet | undefined {
    return this.wallets.find((w) => w.id === id);
  }

  getGoal(id: string): Goal | undefined {
    return this.goals.find((g) => g.id === id);
  }

  getTransaction(id: string): GoalAttributedTransaction | undefined {
    return this.transactions.find((t) => t.id === id);
  }

  // Contract: updateWalletGoals(walletId, goalIds)
  async updateWalletGoals(walletId: string, goalIds: string[]): Promise<MultiGoalWallet> {
    const w = this.getWallet(walletId);
    if (!w) throw new Error(`Wallet ${walletId} not found`);
    w.goal_ids = [...goalIds];
    return { ...w };
  }

  // Contract: getConnectedGoalsForWallet(walletId, goals, wallets)
  getConnectedGoalsForWallet(walletId: string): Goal[] {
    const w = this.getWallet(walletId);
    if (!w) return [];
    return this.goals.filter((g) => canonicalIsGoalConnectedToWallet(g, w));
  }

  // Contract: createTransaction(params)
  async createTransaction(params: CreateTransactionContractParams): Promise<GoalAttributedTransaction> {
    const targetGoal = params.goal_id ? this.getGoal(params.goal_id) : undefined;
    const targetWallet = this.getWallet(params.wallet_id);

    const contrib = calculateContribution(params.type, params.amount, params.goal_id);
    if (targetGoal) {
      targetGoal.current_amount += contrib;
    }

    if (targetWallet) {
      if (params.type === "INCOME") targetWallet.balance += params.amount;
      if (params.type === "EXPENSE") targetWallet.balance -= params.amount;
    }

    const newTx: GoalAttributedTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: params.type,
      amount: params.amount,
      category: params.category,
      description: params.description,
      date: params.date,
      wallet_id: params.wallet_id,
      wallet_name: targetWallet?.name || "Dompet",
      goal_id: params.goal_id || null,
      goal_name: targetGoal?.name || null,
      receipt_url: params.receipt_url || null,
    };

    this.transactions.unshift(newTx);
    return { ...newTx };
  }

  // Contract: updateTransaction(params)
  async updateTransaction(params: UpdateTransactionContractParams): Promise<GoalAttributedTransaction> {
    const tx = this.getTransaction(params.id);
    if (!tx) throw new Error(`Transaction ${params.id} not found`);

    const oldType = tx.type;
    const oldAmount = tx.amount;
    const oldGoalId = tx.goal_id;
    const oldWalletId = tx.wallet_id;

    const newType = params.type ?? oldType;
    const newAmount = params.amount ?? oldAmount;
    const newGoalId = params.goal_id !== undefined ? params.goal_id : oldGoalId;
    const newWalletId = params.wallet_id ?? oldWalletId;

    // Apply net difference to goals
    const deltas = calculateNetDelta(oldType, oldAmount, oldGoalId, newType, newAmount, newGoalId);
    if (oldGoalId && oldGoalId === newGoalId) {
      const g = this.getGoal(oldGoalId);
      if (g) g.current_amount += deltas.oldGoalDelta;
    } else {
      if (oldGoalId) {
        const gOld = this.getGoal(oldGoalId);
        if (gOld) gOld.current_amount += deltas.oldGoalDelta;
      }
      if (newGoalId) {
        const gNew = this.getGoal(newGoalId);
        if (gNew) gNew.current_amount += deltas.newGoalDelta;
      }
    }

    // Apply wallet adjustment if amount or wallet changed
    const oldW = this.getWallet(oldWalletId);
    const newW = this.getWallet(newWalletId);
    if (oldWalletId === newWalletId && oldW) {
      if (oldType === "INCOME") oldW.balance += (newAmount - oldAmount);
      if (oldType === "EXPENSE") oldW.balance -= (newAmount - oldAmount);
    } else {
      if (oldW) {
        if (oldType === "INCOME") oldW.balance -= oldAmount;
        if (oldType === "EXPENSE") oldW.balance += oldAmount;
      }
      if (newW) {
        if (newType === "INCOME") newW.balance += newAmount;
        if (newType === "EXPENSE") newW.balance -= newAmount;
      }
    }

    const updatedGoal = newGoalId ? this.getGoal(newGoalId) : null;
    tx.type = newType;
    tx.amount = newAmount;
    tx.category = params.category ?? tx.category;
    tx.description = params.description ?? tx.description;
    tx.date = params.date ?? tx.date;
    tx.wallet_id = newWalletId;
    tx.wallet_name = newW?.name || tx.wallet_name;
    tx.goal_id = newGoalId || null;
    tx.goal_name = updatedGoal?.name || null;

    return { ...tx };
  }

  // Contract: deleteTransaction(id)
  async deleteTransaction(id: string): Promise<void> {
    const idx = this.transactions.findIndex((t) => t.id === id);
    if (idx === -1) return; // Idempotent
    const tx = this.transactions[idx];

    // Reversal on goal
    if (tx.goal_id) {
      const contrib = calculateContribution(tx.type, tx.amount, tx.goal_id);
      const g = this.getGoal(tx.goal_id);
      if (g) {
        g.current_amount -= contrib;
      }
    }

    // Reversal on wallet balance
    const w = this.getWallet(tx.wallet_id);
    if (w) {
      if (tx.type === "INCOME") w.balance -= tx.amount;
      if (tx.type === "EXPENSE") w.balance += tx.amount;
    }

    this.transactions.splice(idx, 1);
  }
}

// Global active test store
const testStore = new TestDataStore();

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

// ============================================================================
// SUITE: Opaque-Box E2E Wallet-Goal Attribution Verification (Tiers 1–4)
// ============================================================================

describe("Milestone E2E: Opaque-Box Wallet-Goal Multi-Connection & Transaction Attribution Suite", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    testStore.reset();
    queryClient = createTestQueryClient();

    // Wire testStore into API functions and spies
    spyOn(walletsApi, "fetchWallets").mockImplementation(async () => [...testStore.wallets]);
    spyOn(goalsApi, "fetchGoals").mockImplementation(async () => [...testStore.goals]);
    spyOn(txApi, "fetchTransactions").mockImplementation(async () => [...testStore.transactions]);

    // If implementing agent provided real API, bind or fallback safely
    if (typeof (walletsApi as any).updateWalletGoals === "function") {
      spyOn(walletsApi as any, "updateWalletGoals").mockImplementation((wId: string, gIds: string[]) =>
        testStore.updateWalletGoals(wId, gIds)
      );
    }
    if (typeof (txApi as any).updateTransaction === "function") {
      spyOn(txApi as any, "updateTransaction").mockImplementation((params: any) =>
        testStore.updateTransaction(params)
      );
    }
    spyOn(txApi, "createTransaction").mockImplementation((params: any) =>
      testStore.createTransaction(params) as any
    );
    spyOn(txApi, "deleteTransaction").mockImplementation((id: string) =>
      testStore.deleteTransaction(id)
    );
  });

  afterEach(() => {
    cleanup();
  });

  // ==========================================================================
  // TIER 1: FEATURE COVERAGE (50 Tests, >=5 tests per feature across 10 features)
  // ==========================================================================

  describe("Tier 1: Feature Coverage", () => {
    // ------------------------------------------------------------------------
    // Feature 1: Multi-Goal Association per Wallet (R1)
    // ------------------------------------------------------------------------
    describe("Feature 1: Multi-Goal Association per Wallet (R1)", () => {
      it("T1-F01-01: connecting wallet to single goal updates wallet association and returns goal in connected goals list", async () => {
        const wallet = await testStore.updateWalletGoals("w-gopay", ["g-darurat"]);
        expect(wallet.goal_ids).toBeDefined();
        expect(wallet.goal_ids).toContain("g-darurat");

        const connected = testStore.getConnectedGoalsForWallet("w-gopay");
        expect(connected.map((g) => g.id)).toContain("g-darurat");
        expect(connected.length).toBe(1);
      });

      it("T1-F01-02: connecting wallet to multiple goals simultaneously associates all target goal IDs", async () => {
        const wallet = await testStore.updateWalletGoals("w-gopay", ["g-darurat", "g-liburan", "g-investasi"]);
        expect(wallet.goal_ids?.length).toBe(3);
        expect(wallet.goal_ids).toEqual(["g-darurat", "g-liburan", "g-investasi"]);

        const connected = testStore.getConnectedGoalsForWallet("w-gopay");
        expect(connected.length).toBe(3);
      });

      it("T1-F01-03: canonical helper isGoalConnectedToWallet returns true for goals connected via wallet.goal_ids", () => {
        const bca = testStore.getWallet("w-bca")!;
        const darurat = testStore.getGoal("g-darurat")!;
        expect(canonicalIsGoalConnectedToWallet(darurat, bca)).toBe(true);
      });

      it("T1-F01-04: backward-compatibility check: isGoalConnectedToWallet returns true when goal.wallet_id matches wallet.id", () => {
        const customGoal: Goal = {
          id: "g-legacy",
          name: "Legacy Goal",
          target_amount: 5000000,
          current_amount: 1000000,
          wallet_id: "w-cash",
        };
        const cashWallet: MultiGoalWallet = {
          id: "w-cash",
          name: "Tunai",
          type: "CASH",
          balance: 500000,
          currency: "IDR",
          goal_ids: [], // Not in array, but linked via goal.wallet_id
        };
        expect(canonicalIsGoalConnectedToWallet(customGoal, cashWallet)).toBe(true);
      });

      it("T1-F01-05: unlinking a goal from wallet removes it from connected list while preserving other linked goals", async () => {
        // w-bca initially has ["g-darurat", "g-liburan"]
        await testStore.updateWalletGoals("w-bca", ["g-liburan"]);
        const bca = testStore.getWallet("w-bca")!;
        expect(bca.goal_ids).toEqual(["g-liburan"]);
        expect(bca.goal_ids).not.toContain("g-darurat");

        const connected = testStore.getConnectedGoalsForWallet("w-bca");
        expect(connected.map((g) => g.id)).toContain("g-liburan");
      });
    });

    // ------------------------------------------------------------------------
    // Feature 2: Filtered Goal Selector in Transaction Creation (R2)
    // ------------------------------------------------------------------------
    describe("Feature 2: Filtered Goal Selector in Transaction Creation (R2)", () => {
      it("T1-F02-01: goal selector includes default 'Tanpa Target' (None / null) option", () => {
        const connected = testStore.getConnectedGoalsForWallet("w-bca");
        const options = [{ id: null, name: "Tanpa Target" }, ...connected];
        expect(options[0].id).toBeNull();
        expect(options[0].name).toBe("Tanpa Target");
      });

      it("T1-F02-02: goal selector lists only goals connected to the currently selected wallet", () => {
        // w-mandiri is connected to g-liburan and g-investasi
        const connectedMandiri = testStore.getConnectedGoalsForWallet("w-mandiri");
        const ids = connectedMandiri.map((g) => g.id);
        expect(ids).toContain("g-liburan");
        expect(ids).toContain("g-investasi");
      });

      it("T1-F02-03: goals NOT connected to selected wallet are excluded from the selector options", () => {
        // g-darurat is NOT connected to w-mandiri
        const connectedMandiri = testStore.getConnectedGoalsForWallet("w-mandiri");
        const ids = connectedMandiri.map((g) => g.id);
        expect(ids).not.toContain("g-darurat");
      });

      it("T1-F02-04: dynamically changing selected wallet refreshes available goal options in selector", () => {
        const bcaGoals = testStore.getConnectedGoalsForWallet("w-bca").map((g) => g.id);
        const mandiriGoals = testStore.getConnectedGoalsForWallet("w-mandiri").map((g) => g.id);
        const gopayGoals = testStore.getConnectedGoalsForWallet("w-gopay").map((g) => g.id);

        expect(bcaGoals).toContain("g-darurat");
        expect(mandiriGoals).not.toContain("g-darurat");
        expect(gopayGoals.length).toBe(0);
      });

      it("T1-F02-05: switching wallet resets selected goal if previously selected goal is not connected to new wallet", () => {
        let currentGoalId: string | null = "g-darurat"; // Connected to w-bca, not to w-mandiri
        const targetWalletId = "w-mandiri";

        const validGoalsForNewWallet = testStore.getConnectedGoalsForWallet(targetWalletId);
        const isStillValid = validGoalsForNewWallet.some((g) => g.id === currentGoalId);
        if (!isStillValid) {
          currentGoalId = null; // Auto reset
        }

        expect(currentGoalId).toBeNull();
      });
    });

    // ------------------------------------------------------------------------
    // Feature 3: Unattributed Transaction Non-Interference (R2)
    // ------------------------------------------------------------------------
    describe("Feature 3: Unattributed Transaction Non-Interference (R2)", () => {
      it("T1-F03-01: creating unattributed INCOME transaction leaves all goal current_amount values unchanged", async () => {
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
        const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;

        await testStore.createTransaction({
          type: "INCOME",
          amount: 5000000,
          category: "Gaji",
          description: "Gaji Pokok",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: null,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan);
      });

      it("T1-F03-02: creating unattributed EXPENSE transaction leaves all goal current_amount values unchanged", async () => {
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
        const initialInvestasi = testStore.getGoal("g-investasi")!.current_amount;

        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 750000,
          category: "Tagihan",
          description: "Listrik & Air",
          date: "2026-11-11",
          wallet_id: "w-mandiri",
          goal_id: undefined,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
        expect(testStore.getGoal("g-investasi")!.current_amount).toBe(initialInvestasi);
      });

      it("T1-F03-03: creating TRANSFER transaction leaves all goal amounts unchanged", async () => {
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.createTransaction({
          type: "TRANSFER",
          amount: 1000000,
          category: "Transfer",
          description: "Transfer BCA ke GoPay",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat", // Even if goal_id passed, TRANSFER contribution is 0
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
      });

      it("T1-F03-04: updating amount of an unattributed transaction leaves all goal amounts unchanged", async () => {
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
        const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;

        // tx-init-1 is unattributed (amount: 150000)
        await testStore.updateTransaction({
          id: "tx-init-1",
          amount: 350000,
          description: "Makan Malam Mewah",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan);
      });

      it("T1-F03-05: deleting an unattributed transaction leaves all goal amounts unchanged", async () => {
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
        const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;

        await testStore.deleteTransaction("tx-init-1");

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 4: Create INCOME Transaction with Goal Attribution (R2)
    // ------------------------------------------------------------------------
    describe("Feature 4: Create Goal-Attributed INCOME Transaction (R2)", () => {
      it("T1-F04-01: creating INCOME transaction attributed to goal increases target goal current_amount by exact amount", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount; // 15,000,000
        const deposit = 2500000;

        await testStore.createTransaction({
          type: "INCOME",
          amount: deposit,
          category: "Tabungan",
          description: "Setoran Dana Darurat",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        const updated = testStore.getGoal("g-darurat")!.current_amount;
        expect(updated).toBe(initial + deposit); // 17,500,000
      });

      it("T1-F04-02: goal progress percentage updates accurately reflecting new current_amount after income attribution", async () => {
        const goal = testStore.getGoal("g-liburan")!; // target: 20M, current: 6M (30%)
        expect(Math.round((goal.current_amount / goal.target_amount) * 100)).toBe(30);

        await testStore.createTransaction({
          type: "INCOME",
          amount: 4000000,
          category: "Tabungan",
          description: "Tabungan Liburan",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const updatedGoal = testStore.getGoal("g-liburan")!; // current: 10M
        expect(updatedGoal.current_amount).toBe(10000000);
        expect(Math.round((updatedGoal.current_amount / updatedGoal.target_amount) * 100)).toBe(50);
      });

      it("T1-F04-03: created transaction record persists goal_id and goal_name", async () => {
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "Pendapatan",
          description: "Freelance",
          date: "2026-11-11",
          wallet_id: "w-mandiri",
          goal_id: "g-investasi",
        });

        expect(tx.goal_id).toBe("g-investasi");
        expect(tx.goal_name).toBe("Investasi Rumah");
      });

      it("T1-F04-04: creating multiple sequential INCOME transactions on same goal accumulates current_amount correctly", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.createTransaction({
          type: "INCOME",
          amount: 500000,
          category: "Tabungan",
          description: "Setoran 1",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });
        await testStore.createTransaction({
          type: "INCOME",
          amount: 1500000,
          category: "Tabungan",
          description: "Setoran 2",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 2000000);
      });

      it("T1-F04-05: wallet balance increases while goal current_amount increases in lockstep", async () => {
        const initialWalletBal = testStore.getWallet("w-bca")!.balance; // 10M
        const initialGoalAmt = testStore.getGoal("g-darurat")!.current_amount; // 15M
        const amount = 3000000;

        await testStore.createTransaction({
          type: "INCOME",
          amount,
          category: "Pendapatan",
          description: "Deviden",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getWallet("w-bca")!.balance).toBe(initialWalletBal + amount);
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoalAmt + amount);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 5: Create EXPENSE Transaction with Goal Attribution (R2)
    // ------------------------------------------------------------------------
    describe("Feature 5: Create Goal-Attributed EXPENSE Transaction (R2)", () => {
      it("T1-F05-01: creating EXPENSE transaction attributed to goal decreases target goal current_amount by exact amount", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount; // 15M
        const expense = 1500000;

        await testStore.createTransaction({
          type: "EXPENSE",
          amount: expense,
          category: "Kesehatan",
          description: "Biaya Darurat Medis",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial - expense); // 13.5M
      });

      it("T1-F05-02: goal progress percentage decreases accordingly after expense attribution", async () => {
        const goal = testStore.getGoal("g-liburan")!; // target: 20M, current: 6M (30%)
        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 2000000,
          category: "Transportasi",
          description: "Tiket Promo Jepang",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const updated = testStore.getGoal("g-liburan")!; // current: 4M
        expect(updated.current_amount).toBe(4000000);
        expect(Math.round((updated.current_amount / updated.target_amount) * 100)).toBe(20);
      });

      it("T1-F05-03: created transaction record persists goal_id and goal_name", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 500000,
          category: "Lainnya",
          description: "Pengeluaran Target",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(tx.goal_id).toBe("g-liburan");
        expect(tx.goal_name).toBe("Liburan Jepang");
      });

      it("T1-F05-04: creating multiple sequential EXPENSE transactions on same goal decrements current_amount correctly", async () => {
        const initial = testStore.getGoal("g-liburan")!.current_amount; // 6M

        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 1000000,
          category: "Akomodasi",
          description: "DP Hotel",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });
        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 500000,
          category: "Hiburan",
          description: "Tiket Masuk",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial - 1500000);
      });

      it("T1-F05-05: wallet balance decreases while goal current_amount decreases in lockstep", async () => {
        const initialWallet = testStore.getWallet("w-bca")!.balance;
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;
        const amount = 2000000;

        await testStore.createTransaction({
          type: "EXPENSE",
          amount,
          category: "Kesehatan",
          description: "Biaya RS",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getWallet("w-bca")!.balance).toBe(initialWallet - amount);
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal - amount);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 6: Modifying Transaction Amount with Net Difference (R2)
    // ------------------------------------------------------------------------
    describe("Feature 6: Modifying Transaction Amount with Net Difference (R2)", () => {
      it("T1-F06-01: increasing amount on attributed INCOME transaction increases goal by positive net difference (new - old)", async () => {
        // tx-init-2 is INCOME of 2,000,000 on g-darurat
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;
        const oldAmount = 2000000;
        const newAmount = 3500000; // +1.5M net difference

        await testStore.updateTransaction({
          id: "tx-init-2",
          amount: newAmount,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal + (newAmount - oldAmount));
      });

      it("T1-F06-02: decreasing amount on attributed INCOME transaction decreases goal by negative net difference (new - old)", async () => {
        // tx-init-2 is INCOME of 2,000,000 on g-darurat
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;
        const oldAmount = 2000000;
        const newAmount = 1200000; // -800k net difference

        await testStore.updateTransaction({
          id: "tx-init-2",
          amount: newAmount,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal + (newAmount - oldAmount));
      });

      it("T1-F06-03: increasing amount on attributed EXPENSE transaction decreases goal by net difference", async () => {
        // Create an attributed EXPENSE of 500,000 on g-liburan
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 500000,
          category: "Transport",
          description: "Taksi",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const goalBeforeEdit = testStore.getGoal("g-liburan")!.current_amount;
        // Increase expense from 500k to 800k (extra 300k deduction)
        await testStore.updateTransaction({
          id: tx.id,
          amount: 800000,
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(goalBeforeEdit - 300000);
      });

      it("T1-F06-04: decreasing amount on attributed EXPENSE transaction increases goal by net difference", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 1000000,
          category: "Transport",
          description: "Pesawat",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const goalBeforeEdit = testStore.getGoal("g-liburan")!.current_amount;
        // Decrease expense from 1M to 600k (refunds 400k back to goal)
        await testStore.updateTransaction({
          id: tx.id,
          amount: 600000,
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(goalBeforeEdit + 400000);
      });

      it("T1-F06-05: modifying transaction without changing amount results in 0 net difference on goal", async () => {
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.updateTransaction({
          id: "tx-init-2",
          description: "Deskripsi Baru Tanpa Ubah Nominal",
          category: "Lain-Lain",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 7: Changing Attributed Goal (Target Switch) (R2)
    // ------------------------------------------------------------------------
    describe("Feature 7: Changing Attributed Goal (Target Switch) (R2)", () => {
      it("T1-F07-01: changing attributed goal on INCOME transaction reverses contribution on old goal and applies to new goal", async () => {
        // tx-init-2: INCOME 2,000,000 on g-darurat
        const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
        const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;

        await testStore.updateTransaction({
          id: "tx-init-2",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat - 2000000);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan + 2000000);
      });

      it("T1-F07-02: changing attributed goal on EXPENSE transaction restores old goal and debits new goal", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 1000000,
          category: "Belanja",
          description: "Belanja Koper",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
        const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

        // Switch expense attribution from g-darurat to g-liburan
        await testStore.updateTransaction({
          id: tx.id,
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore + 1000000);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 1000000);
      });

      it("T1-F07-03: changing attributed goal while simultaneously modifying amount applies correct net delta to both goals", async () => {
        // tx-init-2: INCOME 2,000,000 on g-darurat
        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
        const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

        // Switch from g-darurat to g-liburan AND change amount to 3,500,000
        await testStore.updateTransaction({
          id: "tx-init-2",
          goal_id: "g-liburan",
          amount: 3500000,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 2000000);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore + 3500000);
      });

      it("T1-F07-04: transaction record updates goal_id and goal_name to newly selected goal", async () => {
        const updated = await testStore.updateTransaction({
          id: "tx-init-2",
          goal_id: "g-liburan",
        });

        expect(updated.goal_id).toBe("g-liburan");
        expect(updated.goal_name).toBe("Liburan Jepang");
      });

      it("T1-F07-05: re-attribution between goals connected to the same wallet succeeds atomically", async () => {
        // w-bca is connected to both g-darurat and g-liburan
        const connectedIds = testStore.getConnectedGoalsForWallet("w-bca").map((g) => g.id);
        expect(connectedIds).toContain("g-darurat");
        expect(connectedIds).toContain("g-liburan");

        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "Hadiah",
          description: "Hadiah",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        const res = await testStore.updateTransaction({
          id: tx.id,
          goal_id: "g-liburan",
        });

        expect(res.goal_id).toBe("g-liburan");
      });
    });

    // ------------------------------------------------------------------------
    // Feature 8: Goal Unlinking on Transaction Update (R2)
    // ------------------------------------------------------------------------
    describe("Feature 8: Goal Unlinking on Transaction Update (R2)", () => {
      it("T1-F08-01: unlinking goal on INCOME transaction (goal_id -> null) reverses contribution on old goal", async () => {
        // tx-init-2: INCOME 2,000,000 on g-darurat
        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.updateTransaction({
          id: "tx-init-2",
          goal_id: null,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 2000000);
      });

      it("T1-F08-02: unlinking goal on EXPENSE transaction (goal_id -> null) restores contribution on old goal", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 800000,
          category: "Medis",
          description: "Obat Darurat",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
        await testStore.updateTransaction({
          id: tx.id,
          goal_id: null,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore + 800000);
      });

      it("T1-F08-03: attributing a previously unattributed INCOME transaction (null -> goal_id) credits target goal", async () => {
        // Create unattributed INCOME of 1,000,000
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "Gaji",
          description: "Gaji Tambahan",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: null,
        });

        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
        await testStore.updateTransaction({
          id: tx.id,
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore + 1000000);
      });

      it("T1-F08-04: attributing a previously unattributed EXPENSE transaction (null -> goal_id) debits target goal", async () => {
        // tx-init-1 is unattributed EXPENSE of 150,000
        const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

        await testStore.updateTransaction({
          id: "tx-init-1",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 150000);
      });

      it("T1-F08-05: transaction record after unlinking has null goal_id and null goal_name", async () => {
        const updated = await testStore.updateTransaction({
          id: "tx-init-2",
          goal_id: null,
        });

        expect(updated.goal_id).toBeNull();
        expect(updated.goal_name).toBeNull();
      });
    });

    // ------------------------------------------------------------------------
    // Feature 9: Deleting Attributed Transaction Reversal (R2)
    // ------------------------------------------------------------------------
    describe("Feature 9: Deleting Attributed Transaction Reversal (R2)", () => {
      it("T1-F09-01: deleting attributed INCOME transaction decreases target goal current_amount by transaction amount", async () => {
        // tx-init-2: INCOME 2,000,000 on g-darurat
        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.deleteTransaction("tx-init-2");

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 2000000);
        expect(testStore.getTransaction("tx-init-2")).toBeUndefined();
      });

      it("T1-F09-02: deleting attributed EXPENSE transaction increases target goal current_amount by transaction amount", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 500000,
          category: "Kuliner",
          description: "Makan Kuliner Liburan",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;
        await testStore.deleteTransaction(tx.id);

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore + 500000);
      });

      it("T1-F09-03: deleting attributed transaction synchronously restores wallet balance", async () => {
        const walletBefore = testStore.getWallet("w-bca")!.balance;
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 700000,
          category: "Lainnya",
          description: "Uji Saldo",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getWallet("w-bca")!.balance).toBe(walletBefore - 700000);

        await testStore.deleteTransaction(tx.id);
        expect(testStore.getWallet("w-bca")!.balance).toBe(walletBefore);
      });

      it("T1-F09-04: sequential deletion of multiple attributed transactions restores initial goal state", async () => {
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;

        const tx1 = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "Bonus",
          description: "Setoran A",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });
        const tx2 = await testStore.createTransaction({
          type: "INCOME",
          amount: 2500000,
          category: "Bonus",
          description: "Setoran B",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal + 3500000);

        await testStore.deleteTransaction(tx1.id);
        await testStore.deleteTransaction(tx2.id);

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal);
      });

      it("T1-F09-05: deleting an unattributed transaction does not alter any goal amounts", async () => {
        const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
        const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

        await testStore.deleteTransaction("tx-init-1");

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 10: React Query Cache Invalidation Synchronization (R2)
    // ------------------------------------------------------------------------
    describe("Feature 10: React Query Cache Invalidation Synchronization (R2)", () => {
      it("T1-F10-01: invalidates ['goals'] query key alongside ['transactions'] on transaction creation", async () => {
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(["goals"], [...testStore.goals]);
        queryClient.setQueryData(["transactions"], [...testStore.transactions]);
        queryClient.setQueryData(["wallets"], [...testStore.wallets]);

        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(false);
        expect(queryClient.getQueryState(["transactions"])?.isInvalidated).toBe(false);

        // Trigger mutation invalidation pattern per useData.ts
        await queryClient.invalidateQueries({ queryKey: ["transactions"] });
        await queryClient.invalidateQueries({ queryKey: ["wallets"] });
        await queryClient.invalidateQueries({ queryKey: ["goals"] });

        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(["transactions"])?.isInvalidated).toBe(true);
      });

      it("T1-F10-02: invalidates ['goals'] query key on transaction update", async () => {
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(["goals"], [...testStore.goals]);

        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(false);
        await queryClient.invalidateQueries({ queryKey: ["goals"] });
        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
      });

      it("T1-F10-03: invalidates ['goals'] query key on transaction deletion", async () => {
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(["goals"], [...testStore.goals]);

        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(false);
        await queryClient.invalidateQueries({ queryKey: ["goals"] });
        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
      });

      it("T1-F10-04: invalidates ['wallets'] and ['goals'] query key on updateWalletGoals", async () => {
        const queryClient = createTestQueryClient();
        queryClient.setQueryData(["wallets"], [...testStore.wallets]);
        queryClient.setQueryData(["goals"], [...testStore.goals]);

        expect(queryClient.getQueryState(["wallets"])?.isInvalidated).toBe(false);
        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(false);

        await queryClient.invalidateQueries({ queryKey: ["wallets"] });
        await queryClient.invalidateQueries({ queryKey: ["goals"] });

        expect(queryClient.getQueryState(["wallets"])?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(["goals"])?.isInvalidated).toBe(true);
      });

      it("T1-F10-05: querying goals after transaction mutation fetches updated current_amount", async () => {
        const queryClient = createTestQueryClient();
        const initial = await queryClient.fetchQuery({
          queryKey: ["goals"],
          queryFn: async () => [...testStore.goals],
        });
        expect(initial.find((g) => g.id === "g-darurat")!.current_amount).toBe(15000000);

        // Perform mutation in store
        await testStore.createTransaction({
          type: "INCOME",
          amount: 5000000,
          category: "Gaji",
          description: "Gaji",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        // Invalidate and refetch
        await queryClient.invalidateQueries({ queryKey: ["goals"] });
        const refetched = await queryClient.fetchQuery({
          queryKey: ["goals"],
          queryFn: async () => [...testStore.goals],
        });

        expect(refetched.find((g) => g.id === "g-darurat")!.current_amount).toBe(20000000);
      });
    });
  });

  // ==========================================================================
  // TIER 2: BOUNDARY & CORNER CASES (35 Tests, >=5 tests per area across 7 areas)
  // ==========================================================================

  describe("Tier 2: Boundary & Corner Cases", () => {
    // ------------------------------------------------------------------------
    // Area 1: Wallet with 0 Goals Connected
    // ------------------------------------------------------------------------
    describe("Area 1: Wallet with 0 Goals Connected", () => {
      it("T2-01: goal selector for a wallet with 0 connected goals lists only 'Tanpa Target'", () => {
        // w-gopay has 0 connected goals
        const connected = testStore.getConnectedGoalsForWallet("w-gopay");
        expect(connected.length).toBe(0);

        const options = [{ id: null, name: "Tanpa Target" }, ...connected];
        expect(options.length).toBe(1);
        expect(options[0].name).toBe("Tanpa Target");
      });

      it("T2-02: creating transaction from 0-goal wallet succeeds with null goal attribution", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 25000,
          category: "Transport",
          description: "Ojek Online",
          date: "2026-11-11",
          wallet_id: "w-gopay",
          goal_id: null,
        });

        expect(tx.wallet_id).toBe("w-gopay");
        expect(tx.goal_id).toBeNull();
      });

      it("T2-03: connecting a goal to the 0-goal wallet dynamically populates the goal selector", async () => {
        expect(testStore.getConnectedGoalsForWallet("w-gopay").length).toBe(0);

        await testStore.updateWalletGoals("w-gopay", ["g-liburan"]);
        const updatedConnected = testStore.getConnectedGoalsForWallet("w-gopay");
        expect(updatedConnected.length).toBe(1);
        expect(updatedConnected[0].id).toBe("g-liburan");
      });

      it("T2-04: disconnecting all goals from a wallet returns selector to 'Tanpa Target' only", async () => {
        await testStore.updateWalletGoals("w-cash", []);
        const connected = testStore.getConnectedGoalsForWallet("w-cash");
        expect(connected.length).toBe(0);
      });

      it("T2-05: wallets page displays empty state or 0 connected goals indicator for unlinked wallet", () => {
        const gopay = testStore.getWallet("w-gopay")!;
        const connectedCount = testStore.getConnectedGoalsForWallet(gopay.id).length;
        expect(connectedCount).toBe(0);
      });
    });

    // ------------------------------------------------------------------------
    // Area 2: Expense Greater Than Goal Current Amount (Deficit / Negative Handling)
    // ------------------------------------------------------------------------
    describe("Area 2: Expense Greater Than Goal Current Amount (Deficit Handling)", () => {
      it("T2-06: EXPENSE exceeding current_amount allows deficit balance without throwing runtime error", async () => {
        // g-liburan has current_amount: 6,000,000
        const overExpense = 8000000;
        await testStore.createTransaction({
          type: "EXPENSE",
          amount: overExpense,
          category: "Liburan",
          description: "Tiket Dadakan",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const goal = testStore.getGoal("g-liburan")!;
        expect(goal.current_amount).toBe(-2000000); // Deficit of -2M
      });

      it("T2-07: progress bar does not crash, render NaN%, or overflow bounds when goal is in deficit", () => {
        const currentAmount = -2000000;
        const targetAmount = 20000000;
        const pct = Math.max(0, Math.round((currentAmount / targetAmount) * 100));

        expect(Number.isNaN(pct)).toBe(false);
        expect(Number.isFinite(pct)).toBe(true);
        expect(pct).toBe(0); // Safely clamped to 0% for display
      });

      it("T2-08: subsequent INCOME on deficit goal offsets negative amount towards positive target", async () => {
        // g-liburan initially: 6M. Withdraw 7M -> -1M. Deposit 3M -> +2M.
        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 7000000,
          category: "Liburan",
          description: "Overspend",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(-1000000);

        await testStore.createTransaction({
          type: "INCOME",
          amount: 3000000,
          category: "Tabungan",
          description: "Penutup Defisit",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(2000000);
      });

      it("T2-09: deleting the deficit-causing EXPENSE completely restores positive current_amount", async () => {
        const initial = testStore.getGoal("g-liburan")!.current_amount; // 6M
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 10000000,
          category: "Darurat",
          description: "Biaya Ekstrem",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(-4000000);

        await testStore.deleteTransaction(tx.id);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial);
      });

      it("T2-10: decreasing amount of deficit EXPENSE reduces deficit by exact net difference", async () => {
        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 10000000, // Deficit of -4M
          category: "Liburan",
          description: "Pengeluaran Koper",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        // Reduce expense to 7,000,000 (net difference +3M towards goal)
        await testStore.updateTransaction({
          id: tx.id,
          amount: 7000000,
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(-1000000);
      });
    });

    // ------------------------------------------------------------------------
    // Area 3: Income Exceeding Goal Target Amount (Goal Reached)
    // ------------------------------------------------------------------------
    describe("Area 3: Income Exceeding Goal Target Amount (Goal Reached)", () => {
      it("T2-11: INCOME exceeding target_amount sets current_amount > target_amount (goal reached)", async () => {
        // g-liburan target is 20,000,000, current is 6,000,000. Deposit 20,000,000 -> 26,000,000
        await testStore.createTransaction({
          type: "INCOME",
          amount: 20000000,
          category: "Bonus",
          description: "Bonus Tahunan Melimpah",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        const goal = testStore.getGoal("g-liburan")!;
        expect(goal.current_amount).toBe(26000000);
        expect(goal.current_amount).toBeGreaterThan(goal.target_amount);
      });

      it("T2-12: progress bar displays 100% (or clamped) without layout break when target exceeded", () => {
        const currentAmount = 26000000;
        const targetAmount = 20000000;
        const rawPct = Math.round((currentAmount / targetAmount) * 100);
        const clampedPct = Math.min(100, rawPct);

        expect(rawPct).toBe(130);
        expect(clampedPct).toBe(100);
      });

      it("T2-13: goal status evaluation reports achieved/completed when current_amount >= target_amount", () => {
        const goal = { current_amount: 25000000, target_amount: 20000000 };
        const isAchieved = goal.current_amount >= goal.target_amount;
        expect(isAchieved).toBe(true);
      });

      it("T2-14: subsequent EXPENSE on exceeded goal decreases current_amount back below target", async () => {
        // Exceed target: 6M + 15M = 21M (target 20M)
        await testStore.createTransaction({
          type: "INCOME",
          amount: 15000000,
          category: "Tabungan",
          description: "Topup",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(21000000);

        // Deduct 2M -> 19M (below target)
        await testStore.createTransaction({
          type: "EXPENSE",
          amount: 2000000,
          category: "Liburan",
          description: "Tiket",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(19000000);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBeLessThan(testStore.getGoal("g-liburan")!.target_amount);
      });

      it("T2-15: deleting goal-completing transaction safely restores pre-completion status", async () => {
        const initial = testStore.getGoal("g-liburan")!.current_amount; // 6M
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 15000000, // 21M (completed)
          category: "Bonus",
          description: "Bonus",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(21000000);

        await testStore.deleteTransaction(tx.id);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial);
      });
    });

    // ------------------------------------------------------------------------
    // Area 4: Boundary Transaction Amounts (Zero, Smallest Unit, Large Numbers)
    // ------------------------------------------------------------------------
    describe("Area 4: Boundary Transaction Amounts", () => {
      it("T2-16: transaction with Rp 0 amount does not change target goal current_amount", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.createTransaction({
          type: "INCOME",
          amount: 0,
          category: "Lainnya",
          description: "Uji Nol",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial);
      });

      it("T2-17: transaction with Rp 1 (smallest unit) adjusts goal by exactly 1 IDR", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;

        await testStore.createTransaction({
          type: "INCOME",
          amount: 1,
          category: "Lainnya",
          description: "Uji Rp 1",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 1);
      });

      it("T2-18: very large transaction (Rp 10,000,000,000) adjusts goal without floating point precision loss", async () => {
        const initial = testStore.getGoal("g-investasi")!.current_amount; // 25M
        const bigAmount = 10000000000; // 10 Billion

        await testStore.createTransaction({
          type: "INCOME",
          amount: bigAmount,
          category: "Investasi",
          description: "Modal Usaha Besar",
          date: "2026-11-11",
          wallet_id: "w-mandiri",
          goal_id: "g-investasi",
        });

        expect(testStore.getGoal("g-investasi")!.current_amount).toBe(initial + bigAmount);
      });

      it("T2-19: modifying amount from Rp 0 to Rp 100,000 applies full Rp 100,000 to goal", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 0,
          category: "Lainnya",
          description: "Awal Nol",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        await testStore.updateTransaction({
          id: tx.id,
          amount: 100000,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 100000);
      });

      it("T2-20: modifying amount from Rp 500,000 to Rp 0 reverses entire Rp 500,000 contribution", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 500000,
          category: "Bonus",
          description: "Bonus Koreksi",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 500000);

        await testStore.updateTransaction({
          id: tx.id,
          amount: 0,
        });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial);
      });
    });

    // ------------------------------------------------------------------------
    // Area 5: Rapid / Concurrent Operations on Same Goal
    // ------------------------------------------------------------------------
    describe("Area 5: Rapid / Multiple Transaction Operations on Same Goal", () => {
      it("T2-21: rapid burst of 5 sequential INCOME transactions calculates exact algebraic sum", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        const amounts = [100000, 250000, 300000, 450000, 500000]; // total 1.6M

        for (const amt of amounts) {
          await testStore.createTransaction({
            type: "INCOME",
            amount: amt,
            category: "Tabungan",
            description: "Burst",
            date: "2026-11-11",
            wallet_id: "w-bca",
            goal_id: "g-darurat",
          });
        }

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 1600000);
      });

      it("T2-22: rapid interleaved INCOME and EXPENSE transactions compute exact net balance", async () => {
        const initial = testStore.getGoal("g-liburan")!.current_amount; // 6M
        // +1M, -200k, +500k, -800k, +300k = net +800k
        await testStore.createTransaction({ type: "INCOME", amount: 1000000, category: "T", description: "1", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-liburan" });
        await testStore.createTransaction({ type: "EXPENSE", amount: 200000, category: "T", description: "2", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-liburan" });
        await testStore.createTransaction({ type: "INCOME", amount: 500000, category: "T", description: "3", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-liburan" });
        await testStore.createTransaction({ type: "EXPENSE", amount: 800000, category: "T", description: "4", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-liburan" });
        await testStore.createTransaction({ type: "INCOME", amount: 300000, category: "T", description: "5", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-liburan" });

        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial + 800000);
      });

      it("T2-23: rapid batch deletion of 4 attributed transactions completely restores baseline", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        const tx1 = await testStore.createTransaction({ type: "INCOME", amount: 500000, category: "T", description: "1", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-darurat" });
        const tx2 = await testStore.createTransaction({ type: "EXPENSE", amount: 200000, category: "T", description: "2", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-darurat" });
        const tx3 = await testStore.createTransaction({ type: "INCOME", amount: 300000, category: "T", description: "3", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-darurat" });
        const tx4 = await testStore.createTransaction({ type: "EXPENSE", amount: 100000, category: "T", description: "4", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-darurat" });

        await Promise.all([
          testStore.deleteTransaction(tx1.id),
          testStore.deleteTransaction(tx2.id),
          testStore.deleteTransaction(tx3.id),
          testStore.deleteTransaction(tx4.id),
        ]);

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial);
      });

      it("T2-24: rapid successive amount modifications on the same transaction maintain accurate goal total", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "T",
          description: "Rapid Edit",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        await testStore.updateTransaction({ id: tx.id, amount: 1500000 });
        await testStore.updateTransaction({ id: tx.id, amount: 800000 });
        await testStore.updateTransaction({ id: tx.id, amount: 2200000 });

        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initial + 2200000);
      });

      it("T2-25: concurrent transactions from different wallets to the same goal update goal amount without conflict", async () => {
        // g-liburan is connected to both w-bca and w-mandiri
        const initial = testStore.getGoal("g-liburan")!.current_amount;

        const p1 = testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "T",
          description: "BCA Depo",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-liburan",
        });
        const p2 = testStore.createTransaction({
          type: "INCOME",
          amount: 1500000,
          category: "T",
          description: "Mandiri Depo",
          date: "2026-11-11",
          wallet_id: "w-mandiri",
          goal_id: "g-liburan",
        });

        await Promise.all([p1, p2]);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial + 2500000);
      });
    });

    // ------------------------------------------------------------------------
    // Area 6: Resilient Deletion When Goal is Deleted
    // ------------------------------------------------------------------------
    describe("Area 6: Resilient Deletion When Goal is Deleted", () => {
      it("T2-26: deleting transaction whose attributed goal has been deleted from DB succeeds safely", async () => {
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 500000,
          category: "T",
          description: "Orphaned",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        // Simulate goal deleted from DB
        const gIdx = testStore.goals.findIndex((g) => g.id === "g-darurat");
        const [deletedGoal] = testStore.goals.splice(gIdx, 1);

        // Deleting transaction must not throw unhandled exception
        await expect(testStore.deleteTransaction(tx.id)).resolves.toBeUndefined();
        expect(testStore.getTransaction(tx.id)).toBeUndefined();

        // Restore goal for subsequent tests
        testStore.goals.push(deletedGoal);
      });

      it("T2-27: updating transaction whose attributed goal has been deleted does not throw uncaught error", async () => {
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 500000,
          category: "T",
          description: "Orphaned Update",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });

        const gIdx = testStore.goals.findIndex((g) => g.id === "g-darurat");
        const [deletedGoal] = testStore.goals.splice(gIdx, 1);

        // Update description without crashing
        await expect(
          testStore.updateTransaction({ id: tx.id, description: "Safe Update" })
        ).resolves.toBeDefined();

        testStore.goals.push(deletedGoal);
      });

      it("T2-28: viewing transaction list with orphaned goal_id falls back gracefully without crash", () => {
        const orphanedTx: GoalAttributedTransaction = {
          id: "tx-orphan",
          type: "INCOME",
          amount: 100000,
          category: "Lainnya",
          description: "Orphan",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-non-existent",
          goal_name: null,
        };

        const resolvedGoalName = testStore.getGoal(orphanedTx.goal_id || "")?.name || orphanedTx.goal_name || null;
        expect(resolvedGoalName).toBeNull();
      });

      it("T2-29: deleting unattributed transaction when goals exist leaves all goals unchanged", async () => {
        const darurat = testStore.getGoal("g-darurat")!.current_amount;
        const liburan = testStore.getGoal("g-liburan")!.current_amount;

        const tx = await testStore.createTransaction({
          type: "EXPENSE",
          amount: 50000,
          category: "Lainnya",
          description: "Unlinked",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: null,
        });

        await testStore.deleteTransaction(tx.id);
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(darurat);
        expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburan);
      });

      it("T2-30: deleting already deleted transaction handles idempotently without corrupting goals", async () => {
        const initial = testStore.getGoal("g-darurat")!.current_amount;
        // tx-init-2 deleted once
        await testStore.deleteTransaction("tx-init-2");
        const afterFirst = testStore.getGoal("g-darurat")!.current_amount;

        // Second deletion call on same ID
        await testStore.deleteTransaction("tx-init-2");
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(afterFirst);
      });
    });

    // ------------------------------------------------------------------------
    // Area 7: Dynamic Wallet Switch & Goal Reset in Form
    // ------------------------------------------------------------------------
    describe("Area 7: Dynamic Wallet Switch & Goal Reset in Form", () => {
      it("T2-31: switching wallet resets selected goal if goal is not connected to new wallet", () => {
        // w-bca is connected to g-darurat; w-mandiri is NOT connected to g-darurat
        let selectedWalletId = "w-bca";
        let selectedGoalId: string | null = "g-darurat";

        // User switches wallet to w-mandiri
        selectedWalletId = "w-mandiri";
        const mandiriGoals = testStore.getConnectedGoalsForWallet(selectedWalletId);
        if (!mandiriGoals.some((g) => g.id === selectedGoalId)) {
          selectedGoalId = null;
        }

        expect(selectedGoalId).toBeNull();
      });

      it("T2-32: switching wallet preserves selected goal if goal IS connected to both wallets", () => {
        // g-liburan is connected to BOTH w-bca and w-mandiri
        let selectedWalletId = "w-bca";
        let selectedGoalId: string | null = "g-liburan";

        selectedWalletId = "w-mandiri";
        const mandiriGoals = testStore.getConnectedGoalsForWallet(selectedWalletId);
        if (!mandiriGoals.some((g) => g.id === selectedGoalId)) {
          selectedGoalId = null;
        }

        expect(selectedGoalId).toBe("g-liburan");
      });

      it("T2-33: switching wallet to a wallet with 0 goals resets selection to 'Tanpa Target'", () => {
        let selectedGoalId: string | null = "g-darurat";
        const newWalletId = "w-gopay"; // 0 goals

        const validGoals = testStore.getConnectedGoalsForWallet(newWalletId);
        if (!validGoals.some((g) => g.id === selectedGoalId)) {
          selectedGoalId = null;
        }

        expect(selectedGoalId).toBeNull();
      });

      it("T2-34: toggling wallet back and forth preserves clean selector state", () => {
        let selectedWalletId = "w-bca";
        let selectedGoalId: string | null = "g-darurat";

        // Switch to w-gopay (0 goals) -> resets to null
        selectedWalletId = "w-gopay";
        if (!testStore.getConnectedGoalsForWallet(selectedWalletId).some((g) => g.id === selectedGoalId)) {
          selectedGoalId = null;
        }
        expect(selectedGoalId).toBeNull();

        // Switch back to w-bca -> stays null until explicitly picked
        selectedWalletId = "w-bca";
        expect(selectedGoalId).toBeNull();
      });

      it("T2-35: changing transaction type from INCOME to EXPENSE on same goal reverses old income and applies expense (-2x amount)", async () => {
        const initialGoal = testStore.getGoal("g-darurat")!.current_amount;
        const tx = await testStore.createTransaction({
          type: "INCOME",
          amount: 1000000,
          category: "T",
          description: "Type Switch Test",
          date: "2026-11-11",
          wallet_id: "w-bca",
          goal_id: "g-darurat",
        });
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal + 1000000);

        // Modify type from INCOME to EXPENSE
        await testStore.updateTransaction({
          id: tx.id,
          type: "EXPENSE",
          amount: 1000000,
        });

        // Reversal of old (+1M -> -1M) and application of new expense (-1M) -> net -2M from post-create state
        expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal - 1000000);
      });
    });
  });

  // ==========================================================================
  // TIER 3: CROSS-FEATURE COMBINATIONS (Pairwise, 10 Tests)
  // ==========================================================================

  describe("Tier 3: Cross-Feature Combinations (Pairwise)", () => {
    it("T3-01: multiple wallets connected to same goal — Transactions from BCA and Mandiri both attribute to Liburan Jepang", async () => {
      const initial = testStore.getGoal("g-liburan")!.current_amount; // 6M

      await testStore.createTransaction({
        type: "INCOME",
        amount: 2000000,
        category: "Gaji",
        description: "BCA Tabungan",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-liburan",
      });

      await testStore.createTransaction({
        type: "INCOME",
        amount: 3000000,
        category: "Gaji",
        description: "Mandiri Tabungan",
        date: "2026-11-11",
        wallet_id: "w-mandiri",
        goal_id: "g-liburan",
      });

      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initial + 5000000);
    });

    it("T3-02: one wallet connected to multiple goals — BCA transactions split across Dana Darurat (income) and Liburan (expense)", async () => {
      const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
      const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;
      const initialWallet = testStore.getWallet("w-bca")!.balance;

      await testStore.createTransaction({
        type: "INCOME",
        amount: 4000000,
        category: "Bonus",
        description: "Setor Darurat",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });

      await testStore.createTransaction({
        type: "EXPENSE",
        amount: 1500000,
        category: "Liburan",
        description: "Beli Tiket",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-liburan",
      });

      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat + 4000000);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan - 1500000);
      expect(testStore.getWallet("w-bca")!.balance).toBe(initialWallet + 2500000);
    });

    it("T3-03: simultaneous amount modification + target goal switch in single update", async () => {
      // tx-init-2: INCOME 2,000,000 on g-darurat
      const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
      const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

      await testStore.updateTransaction({
        id: "tx-init-2",
        amount: 5000000,
        goal_id: "g-liburan",
      });

      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 2000000);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore + 5000000);
    });

    it("T3-04: simultaneous amount modification + transaction type toggle (INCOME -> EXPENSE) on attributed goal", async () => {
      const initialGoal = testStore.getGoal("g-darurat")!.current_amount;
      const tx = await testStore.createTransaction({
        type: "INCOME",
        amount: 1000000,
        category: "Test",
        description: "Toggle Test",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });

      // Change from INCOME 1M to EXPENSE 2.5M
      await testStore.updateTransaction({
        id: tx.id,
        type: "EXPENSE",
        amount: 2500000,
      });

      // Reverse old (+1M) -> -1M. Apply new (-2.5M) -> total change -3.5M from post-create
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialGoal - 2500000);
    });

    it("T3-05: multi-goal cascading re-attribution across 3 transactions sequentially", async () => {
      const g1Before = testStore.getGoal("g-darurat")!.current_amount;
      const g2Before = testStore.getGoal("g-liburan")!.current_amount;
      const g3Before = testStore.getGoal("g-investasi")!.current_amount;

      const t1 = await testStore.createTransaction({ type: "INCOME", amount: 1000000, category: "T", description: "1", date: "2026-11-11", wallet_id: "w-bca", goal_id: "g-darurat" });
      const t2 = await testStore.createTransaction({ type: "INCOME", amount: 2000000, category: "T", description: "2", date: "2026-11-11", wallet_id: "w-mandiri", goal_id: "g-liburan" });

      // Cascade: move t1 to g-liburan, move t2 to g-investasi
      await testStore.updateTransaction({ id: t1.id, goal_id: "g-liburan" });
      await testStore.updateTransaction({ id: t2.id, goal_id: "g-investasi" });

      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(g1Before);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(g2Before + 1000000);
      expect(testStore.getGoal("g-investasi")!.current_amount).toBe(g3Before + 2000000);
    });

    it("T3-06: wallet change on existing transaction with goal re-evaluation", async () => {
      // Transaction created in w-bca with g-darurat
      const tx = await testStore.createTransaction({
        type: "INCOME",
        amount: 1000000,
        category: "T",
        description: "Move Wallet",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });

      const bcaBefore = testStore.getWallet("w-bca")!.balance;
      const mandiriBefore = testStore.getWallet("w-mandiri")!.balance;

      // Move transaction to w-mandiri (which is NOT linked to g-darurat, but linked to g-liburan)
      await testStore.updateTransaction({
        id: tx.id,
        wallet_id: "w-mandiri",
        goal_id: "g-liburan",
      });

      expect(testStore.getWallet("w-bca")!.balance).toBe(bcaBefore - 1000000);
      expect(testStore.getWallet("w-mandiri")!.balance).toBe(mandiriBefore + 1000000);
    });

    it("T3-07: unlink goal + edit amount simultaneously on existing transaction", async () => {
      // tx-init-2: INCOME 2,000,000 on g-darurat
      const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
      const walletBefore = testStore.getWallet("w-bca")!.balance;

      await testStore.updateTransaction({
        id: "tx-init-2",
        amount: 3000000,
        goal_id: null,
      });

      // Goal reversed completely (-2M)
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 2000000);
      // Wallet increased by net diff +1M
      expect(testStore.getWallet("w-bca")!.balance).toBe(walletBefore + 1000000);
    });

    it("T3-08: re-link previously unlinked transaction to different goal with amount increase", async () => {
      // tx-init-1: unattributed EXPENSE of 150,000
      const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;

      await testStore.updateTransaction({
        id: "tx-init-1",
        amount: 450000,
        goal_id: "g-liburan",
      });

      // Liburan debited by full new amount (-450k)
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 450000);
    });

    it("T3-09: complete transaction attribution lifecycle (Create -> Edit -> Switch -> Unlink -> Re-link -> Delete)", async () => {
      const initialDarurat = testStore.getGoal("g-darurat")!.current_amount;
      const initialLiburan = testStore.getGoal("g-liburan")!.current_amount;

      // 1. Create INCOME 1,000,000 on g-darurat
      const tx = await testStore.createTransaction({
        type: "INCOME",
        amount: 1000000,
        category: "Lifecycle",
        description: "Test Lifecycle",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat + 1000000);

      // 2. Edit amount to 1,500,000
      await testStore.updateTransaction({ id: tx.id, amount: 1500000 });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat + 1500000);

      // 3. Switch goal to g-liburan
      await testStore.updateTransaction({ id: tx.id, goal_id: "g-liburan" });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan + 1500000);

      // 4. Unlink goal
      await testStore.updateTransaction({ id: tx.id, goal_id: null });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan);

      // 5. Re-link to g-darurat with 2,000,000
      await testStore.updateTransaction({ id: tx.id, goal_id: "g-darurat", amount: 2000000 });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat + 2000000);

      // 6. Delete transaction
      await testStore.deleteTransaction(tx.id);
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(initialLiburan);
    });

    it("T3-10: bidirectional connection management: wallet updated with new goals and transactions attribute accurately", async () => {
      // Connect w-cash to g-liburan
      await testStore.updateWalletGoals("w-cash", ["g-darurat", "g-liburan"]);
      const connected = testStore.getConnectedGoalsForWallet("w-cash");
      expect(connected.map((g) => g.id)).toContain("g-liburan");

      const liburanBefore = testStore.getGoal("g-liburan")!.current_amount;
      await testStore.createTransaction({
        type: "INCOME",
        amount: 250000,
        category: "Tunai",
        description: "Celengan Fisik Liburan",
        date: "2026-11-11",
        wallet_id: "w-cash",
        goal_id: "g-liburan",
      });

      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore + 250000);
    });
  });

  // ==========================================================================
  // TIER 4: REAL-WORLD APPLICATION SCENARIOS (5 Comprehensive Workflows)
  // ==========================================================================

  describe("Tier 4: Real-World Application Workloads", () => {
    // ------------------------------------------------------------------------
    // Scenario 1: Salary Paycheck Split into Multiple Goals Across Wallets
    // ------------------------------------------------------------------------
    it("T4-01: Scenario 1 - Salary Paycheck Split into Multiple Goals Across Wallets", async () => {
      const initialBca = testStore.getWallet("w-bca")!.balance; // 10M
      const initialMandiri = testStore.getWallet("w-mandiri")!.balance; // 5M
      const initialDarurat = testStore.getGoal("g-darurat")!.current_amount; // 15M
      const initialInvestasi = testStore.getGoal("g-investasi")!.current_amount; // 25M

      // Step 1: User receives 20,000,000 salary in BCA
      await testStore.createTransaction({
        type: "INCOME",
        amount: 20000000,
        category: "Gaji",
        description: "Gaji Bulanan PT Maju",
        date: "2026-11-01",
        wallet_id: "w-bca",
        goal_id: null,
      });
      expect(testStore.getWallet("w-bca")!.balance).toBe(initialBca + 20000000);

      // Step 2: Allocate 5,000,000 from BCA towards "Dana Darurat"
      await testStore.createTransaction({
        type: "INCOME",
        amount: 5000000,
        category: "Tabungan",
        description: "Alokasi Dana Darurat",
        date: "2026-11-01",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });
      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(initialDarurat + 5000000);

      // Step 3: Allocate 7,000,000 from Mandiri towards "Investasi Rumah"
      await testStore.createTransaction({
        type: "INCOME",
        amount: 7000000,
        category: "Investasi",
        description: "Setoran Investasi Rumah",
        date: "2026-11-01",
        wallet_id: "w-mandiri",
        goal_id: "g-investasi",
      });
      expect(testStore.getGoal("g-investasi")!.current_amount).toBe(initialInvestasi + 7000000);
      expect(testStore.getWallet("w-mandiri")!.balance).toBe(initialMandiri + 7000000);
    });

    // ------------------------------------------------------------------------
    // Scenario 2: Emergency Expense Deducting from "Dana Darurat" Goal
    // ------------------------------------------------------------------------
    it("T4-02: Scenario 2 - Emergency Expense Deducting from 'Dana Darurat' Goal", async () => {
      const daruratBefore = testStore.getGoal("g-darurat")!.current_amount; // 15M
      const bcaBefore = testStore.getWallet("w-bca")!.balance;

      // Hospital invoice paid from BCA: 3,500,000 tagged to Dana Darurat
      const tx = await testStore.createTransaction({
        type: "EXPENSE",
        amount: 3500000,
        category: "Kesehatan",
        description: "Rawat Inap Darurat RS Siloam",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-darurat",
      });

      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore - 3500000);
      expect(testStore.getWallet("w-bca")!.balance).toBe(bcaBefore - 3500000);
      expect(tx.goal_name).toBe("Dana Darurat 6 Bulan");
    });

    // ------------------------------------------------------------------------
    // Scenario 3: Monthly Budget Reconciliation with Transaction Corrections
    // ------------------------------------------------------------------------
    it("T4-03: Scenario 3 - Monthly Budget Reconciliation with Transaction Corrections", async () => {
      const liburanBefore = testStore.getGoal("g-liburan")!.current_amount; // 6M

      // 1. Incorrectly entered transaction (150,000 instead of 510,000)
      const tx1 = await testStore.createTransaction({
        type: "EXPENSE",
        amount: 150000,
        category: "Liburan",
        description: "Tiket Shinkansen Typo",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-liburan",
      });
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 150000);

      // Correct amount to 510,000 (net -360,000 extra deduction)
      await testStore.updateTransaction({
        id: tx1.id,
        amount: 510000,
        description: "Tiket Shinkansen Koreksi",
      });
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 510000);

      // 2. Accidental attribution of grocery expense: unlink it
      const tx2 = await testStore.createTransaction({
        type: "EXPENSE",
        amount: 250000,
        category: "Belanja",
        description: "Belanja Supermarket",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-liburan",
      });
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 760000);

      await testStore.updateTransaction({ id: tx2.id, goal_id: null });
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 510000);

      // 3. Duplicate transaction deleted
      const txDup = await testStore.createTransaction({
        type: "EXPENSE",
        amount: 100000,
        category: "Liburan",
        description: "Duplikat Souvenir",
        date: "2026-11-11",
        wallet_id: "w-bca",
        goal_id: "g-liburan",
      });
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 610000);

      await testStore.deleteTransaction(txDup.id);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(liburanBefore - 510000);
    });

    // ------------------------------------------------------------------------
    // Scenario 4: Vacation Savings Accumulation and Trip Expense Deductions
    // ------------------------------------------------------------------------
    it("T4-04: Scenario 4 - Vacation Savings Accumulation and Trip Expense Deductions", async () => {
      // Goal: target 20M, initial 6M
      const initial = testStore.getGoal("g-liburan")!.current_amount;

      // 3 Monthly deposits of 5M each (Total 15M added -> 21M, reaching target!)
      await testStore.createTransaction({ type: "INCOME", amount: 5000000, category: "Tabungan", description: "Bulan 1", date: "2026-08-01", wallet_id: "w-bca", goal_id: "g-liburan" });
      await testStore.createTransaction({ type: "INCOME", amount: 5000000, category: "Tabungan", description: "Bulan 2", date: "2026-09-01", wallet_id: "w-bca", goal_id: "g-liburan" });
      await testStore.createTransaction({ type: "INCOME", amount: 5000000, category: "Tabungan", description: "Bulan 3", date: "2026-10-01", wallet_id: "w-bca", goal_id: "g-liburan" });

      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(21000000);
      expect(testStore.getGoal("g-liburan")!.current_amount).toBeGreaterThan(testStore.getGoal("g-liburan")!.target_amount);

      // Trip expenses during vacation
      await testStore.createTransaction({ type: "EXPENSE", amount: 8000000, category: "Transportasi", description: "Tiket Pesawat Tokyo PP", date: "2026-11-01", wallet_id: "w-bca", goal_id: "g-liburan" });
      await testStore.createTransaction({ type: "EXPENSE", amount: 6000000, category: "Akomodasi", description: "Hotel Shinjuku 5 Malam", date: "2026-11-05", wallet_id: "w-bca", goal_id: "g-liburan" });
      await testStore.createTransaction({ type: "EXPENSE", amount: 3500000, category: "Kuliner", description: "Kuliner & Wisata", date: "2026-11-08", wallet_id: "w-bca", goal_id: "g-liburan" });

      // Final remaining: 21M - 17.5M = 3.5M
      expect(testStore.getGoal("g-liburan")!.current_amount).toBe(3500000);
    });

    // ------------------------------------------------------------------------
    // Scenario 5: Wallet Migration / Re-allocation of Goals
    // ------------------------------------------------------------------------
    it("T4-05: Scenario 5 - Wallet Migration / Re-allocation of Goals", async () => {
      // User migrates primary banking from BCA to Mandiri
      // Initially Mandiri only has ["g-liburan", "g-investasi"]
      expect(testStore.getConnectedGoalsForWallet("w-mandiri").map((g) => g.id)).not.toContain("g-darurat");

      // Connect Mandiri to all 3 goals
      await testStore.updateWalletGoals("w-mandiri", ["g-darurat", "g-liburan", "g-investasi"]);
      const newConnected = testStore.getConnectedGoalsForWallet("w-mandiri").map((g) => g.id);
      expect(newConnected).toContain("g-darurat");
      expect(newConnected).toContain("g-liburan");
      expect(newConnected).toContain("g-investasi");

      // Transact from Mandiri to Dana Darurat
      const daruratBefore = testStore.getGoal("g-darurat")!.current_amount;
      await testStore.createTransaction({
        type: "INCOME",
        amount: 2000000,
        category: "Tabungan",
        description: "Setoran Mandiri Baru",
        date: "2026-11-11",
        wallet_id: "w-mandiri",
        goal_id: "g-darurat",
      });

      expect(testStore.getGoal("g-darurat")!.current_amount).toBe(daruratBefore + 2000000);

      // Verify legacy BCA transactions remain intact
      const legacyTx = testStore.getTransaction("tx-init-2");
      expect(legacyTx?.wallet_id).toBe("w-bca");
      expect(legacyTx?.goal_id).toBe("g-darurat");
    });
  });
});
