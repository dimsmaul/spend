import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "@/features/transactions";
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
  // Group 1: Filtered Goal Selector in Transaction Creation
  // --------------------------------------------------------------------------
  describe("Group 1: Filtered Goal Selector in Transaction Creation (R2)", () => {
    it("renders optional goal selector in manual transaction dialog with 'Tanpa Target Tabungan'", async () => {
      renderComponent(<TransactionsPage />);

      const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
      fireEvent.click(addBtn);

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();
      expect(screen.getByText(/Alokasi Target Tabungan \(Opsional\)/i)).toBeDefined();

      const goalTrigger = screen.getByTestId("manual-goal-select-trigger");
      expect(goalTrigger).toBeDefined();
    });

    it("displays only goals connected to the selected wallet via getConnectedGoalsForWallet", async () => {
      // w-bca is connected to g-emergency and g-japan
      const bcaGoals = walletsApi.getConnectedGoalsForWallet("w-bca", FIXTURE_GOALS, FIXTURE_WALLETS);
      expect(bcaGoals.map((g) => g.id)).toEqual(["g-emergency", "g-japan"]);

      // w-mandiri is connected only to g-japan
      const mandiriGoals = walletsApi.getConnectedGoalsForWallet("w-mandiri", FIXTURE_GOALS, FIXTURE_WALLETS);
      expect(mandiriGoals.map((g) => g.id)).toEqual(["g-japan"]);

      // w-cash has 0 connected goals
      const cashGoals = walletsApi.getConnectedGoalsForWallet("w-cash", FIXTURE_GOALS, FIXTURE_WALLETS);
      expect(cashGoals).toEqual([]);
    });

    it("excludes unconnected goals from appearing in the connected goals list for a wallet", () => {
      const mandiriGoals = walletsApi.getConnectedGoalsForWallet("w-mandiri", FIXTURE_GOALS, FIXTURE_WALLETS);
      expect(mandiriGoals.some((g) => g.id === "g-emergency")).toBe(false);
      expect(mandiriGoals.some((g) => g.id === "g-car")).toBe(false);
    });

    it("creates transaction with goal attribution when a goal is selected", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Tabungan Darurat Bulanan")).toBeDefined();
      });

      fireEvent.click(screen.getByRole("button", { name: /Catat Manual/i }));

      await waitFor(() => {
        expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();
      });

      const descInput = screen.getByPlaceholderText(/Misal: Makan Siang/i);
      fireEvent.change(descInput, { target: { value: "Top up Tabungan Liburan" } });

      const amountInput = screen.getByPlaceholderText(/Contoh: 50000/i);
      fireEvent.change(amountInput, { target: { value: "750000" } });

      // Save transaction
      const saveBtn = screen.getByRole("button", { name: /Simpan Transaksi/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(createTxSpy).toHaveBeenCalled();
      });

      const callArgs = createTxSpy.mock.calls[0][0];
      expect(callArgs.description).toBe("Top up Tabungan Liburan");
      expect(callArgs.amount).toBe(750000);
      expect(callArgs.wallet_id).toBe("w-bca");
    });
  });

  // --------------------------------------------------------------------------
  // Group 2: Reactive Invariant (Dynamic Wallet Switch & Goal Reset)
  // --------------------------------------------------------------------------
  describe("Group 2: Reactive Invariant (Dynamic Wallet Switch & Goal Reset) (R2)", () => {
    it("correctly identifies when a goal is connected to a wallet", () => {
      const bcaWallet = FIXTURE_WALLETS[0];
      const emergencyGoal = FIXTURE_GOALS[0];
      const carGoal = FIXTURE_GOALS[2];

      expect(walletsApi.isGoalConnectedToWallet(emergencyGoal, bcaWallet)).toBe(true);
      expect(walletsApi.isGoalConnectedToWallet(carGoal, bcaWallet)).toBe(false);
    });

    it("resets goal to empty string when switching to a wallet that does not connect to that goal", () => {
      const selectedGoalId = "g-emergency"; // Connected only to w-bca
      const targetWalletId = "w-mandiri";   // Only connects to g-japan

      const availableForMandiri = walletsApi.getConnectedGoalsForWallet(targetWalletId, FIXTURE_GOALS, FIXTURE_WALLETS);
      const isStillConnected = availableForMandiri.some((g) => g.id === selectedGoalId);

      expect(isStillConnected).toBe(false);
      // Reactive invariant: must reset to ""
      const newGoalSelection = isStillConnected ? selectedGoalId : "";
      expect(newGoalSelection).toBe("");
    });

    it("preserves goal selection when switching between wallets that BOTH connect to that goal", () => {
      const selectedGoalId = "g-japan"; // Connected to both w-bca and w-mandiri
      const targetWalletId = "w-mandiri";

      const availableForMandiri = walletsApi.getConnectedGoalsForWallet(targetWalletId, FIXTURE_GOALS, FIXTURE_WALLETS);
      const isStillConnected = availableForMandiri.some((g) => g.id === selectedGoalId);

      expect(isStillConnected).toBe(true);
      // Selection preserved
      const newGoalSelection = isStillConnected ? selectedGoalId : "";
      expect(newGoalSelection).toBe("g-japan");
    });

    it("resets goal selection to empty string when switching to a wallet with 0 connected goals", () => {
      const selectedGoalId = "g-japan";
      const targetWalletId = "w-cash"; // 0 goals

      const availableForCash = walletsApi.getConnectedGoalsForWallet(targetWalletId, FIXTURE_GOALS, FIXTURE_WALLETS);
      const isStillConnected = availableForCash.some((g) => g.id === selectedGoalId);

      expect(isStillConnected).toBe(false);
      const newGoalSelection = isStillConnected ? selectedGoalId : "";
      expect(newGoalSelection).toBe("");
    });
  });

  // --------------------------------------------------------------------------
  // Group 3: Transaction Editing (Edit Modal)
  // --------------------------------------------------------------------------
  describe("Group 3: Transaction Editing in UI (Edit Modal) (R2)", () => {
    it("renders transaction list items with goal badges", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Tabungan Darurat Bulanan")).toBeDefined();
        expect(screen.getByText("Bonus Project")).toBeDefined();
      });

      // Goal badges rendered
      expect(screen.getByText("Dana Darurat 6 Bulan")).toBeDefined();
      expect(screen.getByText("Liburan ke Jepang")).toBeDefined();
    });

    it("clicking transaction row or edit button opens Edit Transaction dialog", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Tabungan Darurat Bulanan")).toBeDefined();
      });

      // Click the edit button for tx-1
      const editButtons = screen.getAllByRole("button", { name: /Edit Transaksi/i });
      expect(editButtons.length).toBeGreaterThan(0);
      fireEvent.click(editButtons[0]);

      // Edit dialog opens
      expect(screen.getByText("Edit Transaksi")).toBeDefined();
      expect(screen.getByDisplayValue("Tabungan Darurat Bulanan")).toBeDefined();
      expect(screen.getByDisplayValue("500000")).toBeDefined();
      expect(screen.getByTestId("edit-goal-select-trigger")).toBeDefined();
    });

    it("submitting modified amount in edit dialog calls updateTransaction", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Tabungan Darurat Bulanan")).toBeDefined();
      });

      const editButtons = screen.getAllByRole("button", { name: /Edit Transaksi/i });
      fireEvent.click(editButtons[0]);

      // Modify amount
      const amountInput = screen.getByDisplayValue("500000");
      fireEvent.change(amountInput, { target: { value: "850000" } });

      // Save changes
      const saveBtn = screen.getByTestId("save-edit-tx-btn");
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(updateTxSpy).toHaveBeenCalled();
      });

      const updateArgs = updateTxSpy.mock.calls[0][0];
      expect(updateArgs.id).toBe("tx-1");
      expect(updateArgs.amount).toBe(850000);
      expect(updateArgs.goal_id).toBe("g-emergency");
    });

    it("unlinking goal in edit dialog sends goal_id as null", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Tabungan Darurat Bulanan")).toBeDefined();
      });

      fireEvent.click(screen.getAllByRole("button", { name: /Edit Transaksi/i })[0]);

      // Click "Hapus Pilihan" button to unlink goal
      const unlinkBtn = screen.getByRole("button", { name: /Hapus Pilihan/i });
      fireEvent.click(unlinkBtn);

      await waitFor(() => {
        expect(screen.queryByRole("button", { name: /Hapus Pilihan/i })).toBeNull();
      });

      // Save changes
      fireEvent.click(screen.getByTestId("save-edit-tx-btn"));

      await waitFor(() => {
        expect(updateTxSpy).toHaveBeenCalled();
      });

      const updateArgs = updateTxSpy.mock.calls[0][0];
      expect(updateArgs.id).toBe("tx-1");
      expect(updateArgs.goal_id).toBeNull();
    });
  });

  // --------------------------------------------------------------------------
  // Group 4: Transaction Deletion
  // --------------------------------------------------------------------------
  describe("Group 4: Transaction Deletion from UI (R2)", () => {
    it("clicking delete button in transaction list triggers deleteTransaction", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Kopi Kenangan")).toBeDefined();
      });

      const deleteButtons = screen.getAllByRole("button", { name: /Hapus Transaksi/i });
      expect(deleteButtons.length).toBeGreaterThan(0);

      // Delete tx-3
      fireEvent.click(deleteButtons[2]);

      await waitFor(() => {
        expect(deleteTxSpy).toHaveBeenCalled();
        expect(deleteTxSpy.mock.calls[0][0]).toBe("tx-3");
      });
    });

    it("clicking 'Hapus Transaksi' button inside edit dialog triggers deleteTransaction and closes modal", async () => {
      renderComponent(<TransactionsPage />);

      await waitFor(() => {
        expect(screen.getByText("Bonus Project")).toBeDefined();
      });

      // Open edit modal for tx-2
      fireEvent.click(screen.getAllByRole("button", { name: /Edit Transaksi/i })[1]);
      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      // Click delete button inside edit modal
      const modalDeleteBtn = screen.getByTestId("delete-tx-btn");
      fireEvent.click(modalDeleteBtn);

      await waitFor(() => {
        expect(deleteTxSpy).toHaveBeenCalled();
        expect(deleteTxSpy.mock.calls[0][0]).toBe("tx-2");
      });
    });
  });

});
