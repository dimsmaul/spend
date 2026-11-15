import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "@/features/transactions";
import * as transactionsApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";
import * as goalsApi from "@/features/goals/query/goals";
import * as txQueries from "@/features/transactions/query/queries";
import type { Transaction, Wallet, Goal } from "@/types";
import { openRowAction } from "@/test/rowMenu";

// ============================================================================
// Fixtures
// ============================================================================

const CHALLENGE_WALLETS: Wallet[] = [
  {
    id: "w-linked-1",
    name: "Dompet Bank Alpha",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    goal_ids: ["g-shared", "g-alpha-only"],
  },
  {
    id: "w-linked-2",
    name: "Dompet Bank Beta",
    type: "BANK",
    balance: 3000000,
    currency: "IDR",
    goal_ids: ["g-shared", "g-beta-only"],
  },
  {
    id: "w-unlinked",
    name: "Dompet Tunai Kosong Target",
    type: "CASH",
    balance: 200000,
    currency: "IDR",
    goal_ids: [],
  },
  {
    id: "w-undefined-goals",
    name: "Dompet Tanpa Array Target",
    type: "E_WALLET",
    balance: 100000,
    currency: "IDR",
    goal_ids: undefined as any,
  },
];

const CHALLENGE_GOALS: Goal[] = [
  {
    id: "g-shared",
    name: "Target Bersama Alpha & Beta",
    target_amount: 10000000,
    current_amount: 5000000,
    deadline: "2027-12-31",
    wallet_id: "w-linked-1",
    icon: "🤝",
  },
  {
    id: "g-alpha-only",
    name: "Target Khusus Alpha",
    target_amount: 5000000,
    current_amount: 1000000,
    deadline: "2026-12-31",
    wallet_id: "w-linked-1",
    icon: "🅰️",
  },
  {
    id: "g-beta-only",
    name: "Target Khusus Beta",
    target_amount: 8000000,
    current_amount: 2000000,
    deadline: "2028-01-31",
    wallet_id: "w-linked-2",
    icon: "🅱️",
  },
];

const CHALLENGE_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-alpha",
    type: "EXPENSE",
    amount: 150000,
    category: "Kuliner",
    description: "Makan Siang Bareng Tim",
    date: "2026-11-12",
    wallet_id: "w-linked-1",
    wallet_name: "Dompet Bank Alpha",
    goal_id: "g-alpha-only",
    goal_name: "Target Khusus Alpha",
  },
  {
    id: "tx-unlinked",
    type: "INCOME",
    amount: 500000,
    category: "Pendapatan",
    description: "Uang Saku Tunai",
    date: "2026-11-11",
    wallet_id: "w-unlinked",
    wallet_name: "Dompet Tunai Kosong Target",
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

function renderTransactions(initialEntry = "/transactions") {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <TransactionsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// ============================================================================
// Adversarial Challenger Suite for Milestone 3 (R4 & R5)
// ============================================================================

describe("Adversarial Empirical Challenger M3: Lifecycle, Presentation & Regressions", () => {
  let walletsSpy: any;
  let goalsSpy: any;
  let txSpy: any;
  let createTxSpy: any;
  let updateTxSpy: any;
  let deleteTxSpy: any;

  beforeEach(() => {
    cleanup();
    (walletQueries.useWallets as any)?.mockRestore?.();
    (txQueries.useTransactions as any)?.mockRestore?.();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    (txQueries.useUpdateTransaction as any)?.mockRestore?.();
    (txQueries.useDeleteTransaction as any)?.mockRestore?.();

    walletsSpy = spyOn(walletsApi, "fetchWallets").mockResolvedValue(
      JSON.parse(JSON.stringify(CHALLENGE_WALLETS))
    );
    spyOn(walletQueries, "useWallets").mockReturnValue({
      data: CHALLENGE_WALLETS,
      isLoading: false,
    } as any);

    goalsSpy = spyOn(goalsApi, "fetchGoals").mockResolvedValue(
      JSON.parse(JSON.stringify(CHALLENGE_GOALS))
    );
    txSpy = spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(
      JSON.parse(JSON.stringify(CHALLENGE_TRANSACTIONS))
    );
    spyOn(txQueries, "useTransactions").mockReturnValue({
      data: CHALLENGE_TRANSACTIONS,
      isLoading: false,
    } as any);

    createTxSpy = spyOn(transactionsApi, "createTransaction").mockImplementation(
      async (params) => ({
        id: `tx-created-${Date.now()}`,
        ...params,
        date: params.date || "2026-11-14",
        wallet_name:
          CHALLENGE_WALLETS.find((w) => w.id === params.wallet_id)?.name || "Dompet",
        goal_name:
          CHALLENGE_GOALS.find((g) => g.id === params.goal_id)?.name || null,
      })
    );

    updateTxSpy = spyOn(transactionsApi, "updateTransaction").mockImplementation(
      async (params) => {
        const existing =
          CHALLENGE_TRANSACTIONS.find((t) => t.id === params.id) ||
          CHALLENGE_TRANSACTIONS[0];
        return {
          ...existing,
          ...params,
          wallet_name:
            CHALLENGE_WALLETS.find(
              (w) => w.id === (params.wallet_id || existing.wallet_id)
            )?.name || existing.wallet_name,
          goal_name:
            CHALLENGE_GOALS.find(
              (g) =>
                g.id ===
                (params.goal_id !== undefined ? params.goal_id : existing.goal_id)
            )?.name || null,
        };
      }
    );

    deleteTxSpy = spyOn(transactionsApi, "deleteTransaction").mockResolvedValue(undefined);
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
  });

  // ==========================================================================
  // Section 1: Wallet Target Visibility & Switching Lifecycle (R5)
  // ==========================================================================
  describe("Section 1: Wallet Target Visibility & Dynamic Switching Lifecycle", () => {
    it("1.1: Target dropdown appears when wallet has connected goals", async () => {
      renderTransactions();

      fireEvent.click(screen.getByRole("button", { name: /Catat Manual/i }));

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();
      // Alpha wallet has 2 goals, dropdown trigger MUST be in the document
      const trigger = screen.queryByTestId("manual-goal-select-trigger");
      expect(trigger).not.toBeNull();
      expect(screen.getByText(/Alokasi Target Tabungan \(Opsional\)/i)).toBeDefined();
    });

    it("1.2: Target dropdown is completely hidden when wallet has 0 connected goals", async () => {
      // Configure wallet list so default wallet is unlinked
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: [CHALLENGE_WALLETS[2]], // w-unlinked (goal_ids: [])
        isLoading: false,
      } as any);

      renderTransactions();

      fireEvent.click(screen.getByRole("button", { name: /Catat Manual/i }));

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();
      expect(screen.queryByTestId("manual-goal-select-trigger")).toBeNull();
      expect(screen.queryByText(/Alokasi Target Tabungan \(Opsional\)/i)).toBeNull();
    });

    it("1.3: Target dropdown is hidden when wallet has undefined goal_ids array", async () => {
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: [CHALLENGE_WALLETS[3]], // w-undefined-goals
        isLoading: false,
      } as any);

      renderTransactions();

      fireEvent.click(screen.getByRole("button", { name: /Catat Manual/i }));

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();
      expect(screen.queryByTestId("manual-goal-select-trigger")).toBeNull();
    });

    it("1.4: Switching between two linked wallets sharing a goal preserves the active goal selection", () => {
      const availableAlpha = walletsApi.getConnectedGoalsForWallet(
        "w-linked-1",
        CHALLENGE_GOALS,
        CHALLENGE_WALLETS
      );
      const availableBeta = walletsApi.getConnectedGoalsForWallet(
        "w-linked-2",
        CHALLENGE_GOALS,
        CHALLENGE_WALLETS
      );

      // Both connect to g-shared
      expect(availableAlpha.some((g) => g.id === "g-shared")).toBe(true);
      expect(availableBeta.some((g) => g.id === "g-shared")).toBe(true);

      let currentGoalId = "g-shared";
      const simulateWalletSwitch = (toWalletId: string) => {
        const available = walletsApi.getConnectedGoalsForWallet(
          toWalletId,
          CHALLENGE_GOALS,
          CHALLENGE_WALLETS
        );
        if (currentGoalId && !available.some((g) => g.id === currentGoalId)) {
          currentGoalId = "";
        }
      };

      simulateWalletSwitch("w-linked-2");
      expect(currentGoalId).toBe("g-shared");
    });

    it("1.5: Switching between two linked wallets with disjoint goals clears the unshared goal selection", () => {
      let currentGoalId = "g-alpha-only"; // Only connected to w-linked-1
      const simulateWalletSwitch = (toWalletId: string) => {
        const available = walletsApi.getConnectedGoalsForWallet(
          toWalletId,
          CHALLENGE_GOALS,
          CHALLENGE_WALLETS
        );
        if (currentGoalId && !available.some((g) => g.id === currentGoalId)) {
          currentGoalId = "";
        }
      };

      simulateWalletSwitch("w-linked-2"); // Beta only has g-shared and g-beta-only
      expect(currentGoalId).toBe("");
    });

    it("1.6: Switching from a linked wallet to an unlinked wallet clears goal selection", () => {
      let currentGoalId = "g-shared";
      const simulateWalletSwitch = (toWalletId: string) => {
        const available = walletsApi.getConnectedGoalsForWallet(
          toWalletId,
          CHALLENGE_GOALS,
          CHALLENGE_WALLETS
        );
        if (currentGoalId && !available.some((g) => g.id === currentGoalId)) {
          currentGoalId = "";
        }
      };

      simulateWalletSwitch("w-unlinked");
      expect(currentGoalId).toBe("");
    });

    it("1.7: Edit Dialog renders target dropdown for transaction with linked wallet, but omits it for unlinked wallet", async () => {
      renderTransactions();

      await waitFor(() => {
        expect(screen.getByText("Makan Siang Bareng Tim")).toBeDefined();
        expect(screen.getByText("Uang Saku Tunai")).toBeDefined();
      });

      // 1. Open edit dialog for tx-alpha (w-linked-1) -> target dropdown must exist
      fireEvent.click(screen.getByTestId("tx-row-tx-alpha"));
      expect(screen.getByText("Edit Transaksi")).toBeDefined();
      expect(screen.queryByTestId("edit-goal-select-trigger")).not.toBeNull();

      // Close dialog
      fireEvent.click(screen.getByRole("button", { name: /Batal/i }));

      // 2. Open edit dialog for tx-unlinked (w-unlinked) -> target dropdown must NOT exist
      fireEvent.click(screen.getByTestId("tx-row-tx-unlinked"));
      expect(screen.getByText("Edit Transaksi")).toBeDefined();
      expect(screen.queryByTestId("edit-goal-select-trigger")).toBeNull();
      expect(screen.queryByText(/Alokasi Target Tabungan \(Opsional\)/i)).toBeNull();
    });
  });

  // ==========================================================================
  // Section 2: List Presentation & Edit Delete Button (R4)
  // ==========================================================================
  describe("Section 2: List Presentation (Tailwind divide) & Icon-Only Delete Button", () => {
    it("2.1: Transaction list container has divide-y divide-border styling without card wrappers", () => {
      const { container } = renderTransactions();

      const divideContainer = container.querySelector(".divide-y.divide-border");
      expect(divideContainer).not.toBeNull();
      expect(divideContainer?.classList.contains("overflow-hidden")).toBe(true);
      expect(divideContainer?.classList.contains("rounded-3xl")).toBe(true);
      expect(divideContainer?.classList.contains("bg-card")).toBe(true);
    });

    it("2.2: Transaction row items do not use individual border-b or card wrapper artifacts", () => {
      renderTransactions();

      const row = screen.getByTestId("tx-row-tx-alpha");
      expect(row).toBeDefined();

      // Must not contain border-b
      expect(row.className).not.toContain("border-b");
      // Must use py-3 px-3 gap-3
      expect(row.className).toContain("py-3");
      expect(row.className).toContain("px-3");
      expect(row.className).toContain("cursor-pointer");
    });

    it("2.3: Clicking a transaction row opens the Edit Transaction dialog", async () => {
      renderTransactions();

      const row = screen.getByTestId("tx-row-tx-alpha");
      fireEvent.click(row);

      await waitFor(() => {
        expect(screen.getByText("Edit Transaksi")).toBeDefined();
        expect(screen.getByDisplayValue("Makan Siang Bareng Tim")).toBeDefined();
      });
    });

    it("2.4: Delete button in Edit Transaction dialog is strictly icon-only with accessible sr-only text", async () => {
      renderTransactions();

      fireEvent.click(screen.getByTestId("tx-row-tx-alpha"));

      const deleteBtn = screen.getByTestId("delete-tx-btn");
      expect(deleteBtn).toBeDefined();

      // Check accessible label / title
      expect(deleteBtn.getAttribute("aria-label")).toBe("Hapus Transaksi");
      expect(deleteBtn.getAttribute("title")).toBe("Hapus Transaksi");

      // Check sr-only element
      const srOnly = deleteBtn.querySelector(".sr-only");
      expect(srOnly).not.toBeNull();
      expect(srOnly?.textContent).toBe("Hapus Transaksi");

      // Verify button renders Trash2 icon (lucide-trash-2 or lucide-trash)
      const trashIcon = deleteBtn.querySelector("svg");
      expect(trashIcon).not.toBeNull();
      expect(
        trashIcon?.classList.contains("lucide-trash-2") ||
        trashIcon?.classList.contains("lucide-trash")
      ).toBe(true);
    });

    it("2.5: Clicking delete button in Edit Dialog triggers deleteTxMutation and closes modal", async () => {
      renderTransactions();

      fireEvent.click(screen.getByTestId("tx-row-tx-alpha"));
      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      const deleteBtn = screen.getByTestId("delete-tx-btn");
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(deleteTxSpy.mock.calls.length).toBeGreaterThan(0);
        expect(deleteTxSpy.mock.calls[0][0]).toBe("tx-alpha");
      });
    });

    it("2.6: When deleteTxMutation is pending, delete button is disabled and renders Loader2 spinner", () => {
      spyOn(txQueries, "useDeleteTransaction").mockReturnValue({
        mutateAsync: async () => {},
        isPending: true,
      } as any);

      renderTransactions();

      fireEvent.click(screen.getByTestId("tx-row-tx-alpha"));

      const deleteBtn = screen.getByTestId("delete-tx-btn") as HTMLButtonElement;
      expect(deleteBtn.disabled).toBe(true);

      const spinner = deleteBtn.querySelector(".lucide-loader-2.animate-spin");
      expect(spinner).not.toBeNull();
    });

    it("2.7: Row-level delete button deletes transaction without opening edit modal (stopPropagation)", async () => {
      renderTransactions();

      // the row's actions are in a "..." menu; picking Delete must not also open the edit dialog
      await openRowAction("tx-alpha", "delete");
      expect(screen.queryByTestId("save-edit-tx-btn") === null).toBe(true);

      await waitFor(() => {
        expect(deleteTxSpy.mock.calls.length).toBeGreaterThan(0);
        expect(deleteTxSpy.mock.calls[0][0]).toBe("tx-alpha");
      });
    });
  });

  // ==========================================================================
  // Section 3: Pairwise Combinations & Adversarial Edge Cases
  // ==========================================================================
  describe("Section 3: Pairwise Combinations & Boundary Cases", () => {
    it("3.1: Rapid consecutive switches across multiple wallets correctly track target availability", () => {
      const sequence = ["w-linked-1", "w-unlinked", "w-linked-2", "w-undefined-goals", "w-linked-1"];
      const expectedVisibility = [true, false, true, false, true];

      sequence.forEach((walletId, idx) => {
        const available = walletsApi.getConnectedGoalsForWallet(
          walletId,
          CHALLENGE_GOALS,
          CHALLENGE_WALLETS
        );
        expect(available.length > 0).toBe(expectedVisibility[idx]);
      });
    });

    it("3.2: Transaction creation with non-numeric or zero amount is prevented", async () => {
      renderTransactions();

      fireEvent.click(screen.getByRole("button", { name: /Catat Manual/i }));

      // Enter description but 0 amount
      fireEvent.change(screen.getByPlaceholderText(/Misal: Makan Siang Nasi Padang/i), {
        target: { value: "Test Zero Amount" },
      });
      fireEvent.change(screen.getByPlaceholderText(/Contoh: 50000/i), {
        target: { value: "0" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Simpan Transaksi/i }));

      expect(createTxSpy).not.toHaveBeenCalled();
    });

    it("3.3: Saving edit with amount zero does not trigger mutation", async () => {
      renderTransactions();

      fireEvent.click(screen.getByTestId("tx-row-tx-alpha"));
      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      const amountInput = screen.getByPlaceholderText(/Contoh: 50000/i);
      fireEvent.change(amountInput, { target: { value: "0" } });

      fireEvent.click(screen.getByTestId("save-edit-tx-btn"));

      expect(updateTxSpy).not.toHaveBeenCalled();
    });
  });
});
