import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GoalsPage } from "@/features/goals";
import * as transactionsApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";
import * as goalsApi from "@/features/goals/query/goals";
import * as txQueries from "@/features/transactions/query/queries";
import type { Transaction, Wallet, Goal } from "@/types";

// ============================================================================
// Test Fixtures
// ============================================================================

const FIXTURE_WALLETS: Wallet[] = [
  {
    id: "w-bca",
    name: "BCA Tabungan",
    type: "BANK",
    balance: 10000000,
    currency: "IDR",
    goal_ids: ["g-emergency", "g-japan"],
  },
  {
    id: "w-mandiri",
    name: "Mandiri Payroll",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    goal_ids: ["g-japan"],
  },
  {
    id: "w-cash",
    name: "Dompet Tunai",
    type: "CASH",
    balance: 500000,
    currency: "IDR",
    goal_ids: [],
  },
];

const FIXTURE_GOALS: Goal[] = [
  {
    id: "g-emergency",
    name: "Dana Darurat 6 Bulan",
    target_amount: 30000000,
    current_amount: 15000000,
    deadline: "2027-12-31",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    icon: "🛡️",
  },
  {
    id: "g-japan",
    name: "Liburan ke Jepang",
    target_amount: 20000000,
    current_amount: 8000000,
    deadline: "2026-11-30",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
    icon: "✈️",
  },
  {
    id: "g-car",
    name: "DP Mobil Baru",
    target_amount: 50000000,
    current_amount: 10000000,
    deadline: "2028-06-30",
    wallet_id: null,
    wallet_name: null,
    icon: "🚗",
  },
];

const FIXTURE_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-1",
    type: "EXPENSE",
    amount: 500000,
    category: "Investasi",
    description: "Tabungan Darurat Bulanan",
    date: "2026-11-10",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    goal_id: "g-emergency",
    goal_name: "Dana Darurat 6 Bulan",
  },
  {
    id: "tx-2",
    type: "INCOME",
    amount: 1000000,
    category: "Pendapatan",
    description: "Bonus Project",
    date: "2026-11-09",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
    goal_id: "g-japan",
    goal_name: "Liburan ke Jepang",
  },
  {
    id: "tx-3",
    type: "EXPENSE",
    amount: 50000,
    category: "Kuliner",
    description: "Kopi Kenangan",
    date: "2026-11-08",
    wallet_id: "w-cash",
    wallet_name: "Dompet Tunai",
    goal_id: null,
    goal_name: null,
  },
];

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderComponent(ui: React.ReactElement, initialEntry = "/transactions") {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// ============================================================================
// Component Tests Suite: Reactive Goal Selector & Interaction Flow
// ============================================================================

describe("Milestone 2 Component Suite: Reactive Goal Selector, Edit Modal & Delete Action", () => {
  let walletsSpy: any;
  let goalsSpy: any;
  let txSpy: any;
  let createTxSpy: any;
  let updateTxSpy: any;
  let deleteTxSpy: any;
  let updateWalletGoalsSpy: any;
  let createGoalSpy: any;

  beforeEach(() => {
    cleanup();
    (walletQueries.useWallets as any)?.mockRestore?.();
    (txQueries.useTransactions as any)?.mockRestore?.();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    (txQueries.useUpdateTransaction as any)?.mockRestore?.();
    (txQueries.useDeleteTransaction as any)?.mockRestore?.();
    walletsSpy = spyOn(walletsApi, "fetchWallets").mockResolvedValue(JSON.parse(JSON.stringify(FIXTURE_WALLETS)));
    goalsSpy = spyOn(goalsApi, "fetchGoals").mockResolvedValue(JSON.parse(JSON.stringify(FIXTURE_GOALS)));
    txSpy = spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(JSON.parse(JSON.stringify(FIXTURE_TRANSACTIONS)));

    createTxSpy = spyOn(transactionsApi, "createTransaction").mockImplementation(async (params) => ({
      id: `tx-new-${Date.now()}`,
      ...params,
      date: params.date || "2026-11-11",
      wallet_name: FIXTURE_WALLETS.find((w) => w.id === params.wallet_id)?.name || "Dompet",
      goal_name: FIXTURE_GOALS.find((g) => g.id === params.goal_id)?.name || null,
    }));

    updateTxSpy = spyOn(transactionsApi, "updateTransaction").mockImplementation(async (params) => {
      const existing = FIXTURE_TRANSACTIONS.find((t) => t.id === params.id) || FIXTURE_TRANSACTIONS[0];
      return {
        ...existing,
        ...params,
        type: params.type || existing.type,
        amount: params.amount !== undefined ? params.amount : existing.amount,
        wallet_name: FIXTURE_WALLETS.find((w) => w.id === (params.wallet_id || existing.wallet_id))?.name,
        goal_name: FIXTURE_GOALS.find((g) => g.id === (params.goal_id !== undefined ? params.goal_id : existing.goal_id))?.name || null,
      };
    });

    deleteTxSpy = spyOn(transactionsApi, "deleteTransaction").mockResolvedValue(undefined);

    updateWalletGoalsSpy = spyOn(walletsApi, "updateWalletGoals").mockImplementation(async (wId, gIds) => {
      const w = FIXTURE_WALLETS.find((wal) => wal.id === wId) || FIXTURE_WALLETS[0];
      return { ...w, goal_ids: gIds };
    });

    createGoalSpy = spyOn(goalsApi, "createGoal").mockImplementation(async (g) => ({
      id: `g-new-${Date.now()}`,
      name: g.name,
      target_amount: g.target_amount,
      current_amount: g.current_amount || 0,
      deadline: g.deadline || null,
      wallet_id: g.wallet_id || null,
      wallet_name: FIXTURE_WALLETS.find((w) => w.id === g.wallet_id)?.name || null,
    }));
  });

  afterEach(() => {
    cleanup();
    (walletQueries.useWallets as any)?.mockRestore?.();
    (txQueries.useTransactions as any)?.mockRestore?.();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    (txQueries.useUpdateTransaction as any)?.mockRestore?.();
    (txQueries.useDeleteTransaction as any)?.mockRestore?.();
    walletsSpy?.mockRestore?.();
    goalsSpy?.mockRestore?.();
    txSpy?.mockRestore?.();
    createTxSpy?.mockRestore?.();
    updateTxSpy?.mockRestore?.();
    deleteTxSpy?.mockRestore?.();
    updateWalletGoalsSpy?.mockRestore?.();
    createGoalSpy?.mockRestore?.();
  });

  // --------------------------------------------------------------------------
  // Group 6: GoalsPage Wallet Attribution
  // --------------------------------------------------------------------------
  describe("Group 6: GoalsPage Wallet Attribution (R1)", () => {
    it("renders connected wallet badges on goal cards in GoalsPage", async () => {
      renderComponent(<GoalsPage />, "/goals");

      await waitFor(() => {
        expect(screen.getByText("Target Tabungan (Goals)")).toBeDefined();
        expect(screen.getByText("Dana Darurat 6 Bulan")).toBeDefined();
      });

      // Check that connected wallet badges appear on goal cards
      expect(screen.getAllByText("BCA Tabungan").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Mandiri Payroll").length).toBeGreaterThan(0);
    });

    it("opening 'Buat Target Baru' renders wallet selection checkboxes", async () => {
      renderComponent(<GoalsPage />, "/goals");

      await waitFor(() => {
        expect(screen.getByText("Akumulasi Seluruh Target Tabungan")).toBeDefined();
      });

      fireEvent.click(screen.getByRole("button", { name: /Buat Target Baru/i }));

      expect(screen.getByText("Buat Target Tabungan Impian")).toBeDefined();
      expect(screen.getByText(/Hubungkan ke Dompet \(Bisa lebih dari satu\)/i)).toBeDefined();

      // Renders wallet options
      await waitFor(() => {
        expect(screen.getByTestId("create-goal-wallet-checkbox-w-bca")).toBeDefined();
        expect(screen.getByTestId("create-goal-wallet-checkbox-w-mandiri")).toBeDefined();
        expect(screen.getByTestId("create-goal-wallet-checkbox-w-cash")).toBeDefined();
      });
    });

    it("creating goal with selected wallets triggers createGoal mutation", async () => {
      renderComponent(<GoalsPage />, "/goals");

      await waitFor(() => {
        expect(screen.getByText("Akumulasi Seluruh Target Tabungan")).toBeDefined();
      });

      fireEvent.click(screen.getByRole("button", { name: /Buat Target Baru/i }));

      await waitFor(() => {
        expect(screen.getByTestId("create-goal-wallet-checkbox-w-bca")).toBeDefined();
      });

      const nameInput = screen.getByPlaceholderText(/Misal: Liburan Jepang/i);
      fireEvent.change(nameInput, { target: { value: "Renovasi Rumah" } });

      const amountInput = screen.getByPlaceholderText(/Misal: 25000000/i);
      fireEvent.change(amountInput, { target: { value: "40000000" } });

      const saveBtn = screen.getByRole("button", { name: /Simpan Target/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(createGoalSpy).toHaveBeenCalled();
      });

      const goalArgs = createGoalSpy.mock.calls[0][0];
      expect(goalArgs.name).toBe("Renovasi Rumah");
      expect(goalArgs.target_amount).toBe(40000000);
      expect(goalArgs.wallet_id).toBe("w-bca");
    });
  });
});
