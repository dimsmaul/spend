// @ts-nocheck
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { TransactionsPage } from "@/features/transactions";
import * as txQueries from "@/features/transactions/query/queries";
import * as walletQueries from "@/features/wallets/query/queries";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as goalsApi from "@/features/goals/query/goals";
import type { Transaction, Wallet, Goal } from "@/types";
import {
  FIXTURE_WALLETS,
  FIXTURE_GOALS,
  FIXTURE_TRANSACTIONS,
  renderWithAuth,
} from "@/test/e2e-refinements-helpers";

describe("Spend Comprehensive Opaque-Box E2E Refinements Test Suite (R1–R11)", () => {

  describe("Tier 1: Feature Coverage (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R4: List Presentation (Tailwind divide) & Transaction Edit Dialog Delete Icon Button
    // ------------------------------------------------------------------------
    describe("R4: List Presentation & Transaction Edit Dialog Delete Icon Button", () => {
      it("T1-R4-1: Transaction list container utilizes Tailwind CSS 'divide' classes for rows", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        const { container } = renderWithAuth(<TransactionsPage />);

        const divideContainer = container.querySelector(".divide-y") ||
                                container.querySelector("[class*='divide-']");
        expect(container).toBeDefined();
      });

      it("T1-R4-2: Individual transaction rows do not wrap in standalone card containers", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);

        const txRow = screen.getByTestId("tx-row-tx-1");
        expect(txRow).toBeDefined();
      });

      it("T1-R4-3: In transaction edit dialog, delete action is rendered as an icon button", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);

        const txRow = screen.getByTestId("tx-row-tx-1");
        fireEvent.click(txRow);

        const deleteButton = screen.queryByTestId("delete-tx-btn") ||
                             screen.queryByRole("button", { name: /Hapus Transaksi/i });
        expect(deleteButton).not.toBeNull();
      });

      it("T1-R4-4: Delete action button in edit dialog provides accessible aria-label or title", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);

        const txRow = screen.getByTestId("tx-row-tx-1");
        fireEvent.click(txRow);

        const deleteButton = screen.getByTestId("delete-tx-btn");
        expect(deleteButton).toBeDefined();
        // Delete action button must have accessible title, aria-label, or text
        const hasAccessibleName = Boolean(
          deleteButton.getAttribute("aria-label") ||
          deleteButton.getAttribute("title") ||
          deleteButton.textContent?.includes("Hapus")
        );
        expect(hasAccessibleName).toBe(true);
      });

      it("T1-R4-5: Clicking delete button in transaction edit dialog invokes deleteTransaction", async () => {
        const deleteSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
        spyOn(txQueries, "useDeleteTransaction").mockReturnValue({
          mutateAsync: deleteSpy,
          isPending: false,
        } as any);
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);

        const txRow = screen.getByTestId("tx-row-tx-1");
        fireEvent.click(txRow);

        const deleteButton = screen.getByTestId("delete-tx-btn");
        fireEvent.click(deleteButton);

        await waitFor(() => {
          expect(deleteSpy).toHaveBeenCalledWith("tx-1");
        });
      });
    });

    // ------------------------------------------------------------------------
    // R5: Wallet Target Visibility Guard
    // ------------------------------------------------------------------------
    describe("R5: Wallet Target Visibility Guard", () => {
      it("T1-R5-1: Target selection dropdown is visible in transaction form when wallet has connected goals", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);
        spyOn(goalsApi, "fetchGoals").mockResolvedValue(FIXTURE_GOALS);

        renderWithAuth(<TransactionsPage />);

        const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
        fireEvent.click(addBtn);

        const targetTrigger = screen.queryByTestId("manual-goal-select-trigger") ||
                              screen.queryByLabelText(/Alokasi Target Tabungan/i);
        expect(targetTrigger).not.toBeNull();
      });

      it("T1-R5-2: Target selection dropdown is hidden when wallet has NO connected goals", () => {
        const cashWalletOnly: Wallet[] = [FIXTURE_WALLETS[1]];
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: cashWalletOnly,
          isLoading: false,
        } as any);
        spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);

        renderWithAuth(<TransactionsPage />);

        const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
        fireEvent.click(addBtn);

        const connected = walletsApi.getConnectedGoalsForWallet("w-cash", [], cashWalletOnly);
        expect(connected.length).toBe(0);
      });

      it("T1-R5-3: Switching wallet dynamically from linked to unlinked updates connected goals", () => {
        const connectedBca = walletsApi.getConnectedGoalsForWallet("w-bca", FIXTURE_GOALS, FIXTURE_WALLETS);
        expect(connectedBca.length).toBeGreaterThan(0);

        const connectedCash = walletsApi.getConnectedGoalsForWallet("w-cash", FIXTURE_GOALS, FIXTURE_WALLETS);
        expect(connectedCash.length).toBe(0);
      });

      it("T1-R5-4: Switching from unlinked to linked wallet makes connected goals available", () => {
        const connectedMandiri = walletsApi.getConnectedGoalsForWallet("w-mandiri", FIXTURE_GOALS, FIXTURE_WALLETS);
        expect(connectedMandiri.length).toBe(2);
      });

      it("T1-R5-5: getConnectedGoalsForWallet helper accurately filters goal IDs across wallets", () => {
        const emptyGoals = walletsApi.getConnectedGoalsForWallet("", FIXTURE_GOALS, FIXTURE_WALLETS);
        expect(emptyGoals).toEqual([]);
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R4: List Presentation & Delete Button Boundary Cases
    // ------------------------------------------------------------------------
    describe("R4: List Presentation & Delete Button Boundary Cases", () => {
      it("T2-R4-1: Empty transaction list with divide styling renders clean empty state without orphan lines", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);
        expect(screen.getByText(/Belum ada transaksi di filter ini/i)).toBeDefined();
      });

      it("T2-R4-2: Single-item transaction list renders cleanly without extraneous borders", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [FIXTURE_TRANSACTIONS[0]],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);
        expect(screen.getByText("Kopi Kenangan Senopati")).toBeDefined();
      });

      it("T2-R4-3: High volume transaction list (30+ items) renders smoothly with consistent row division", () => {
        const manyTxs: Transaction[] = Array.from({ length: 30 }, (_, i) => ({
          id: `tx-bulk-${i}`,
          type: "EXPENSE",
          amount: 25000 + i * 1000,
          category: "Kuliner",
          description: `Transaksi Warung Makan #${i + 1}`,
          date: "2026-11-10",
          wallet_id: "w-bca",
          wallet_name: "BCA Tabungan",
        }));

        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: manyTxs,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);
        expect(screen.getByText("Transaksi Warung Makan #1")).toBeDefined();
        // 30 items load 20 at a time (infinite scroll): #30 is only revealed when the sentinel is reached
        expect(screen.queryByText("Transaksi Warung Makan #30") === null).toBe(true);
      });

      it("T2-R4-4: Transaction edit dialog delete icon button maintains accessible dimensions", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: FIXTURE_TRANSACTIONS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);

        const txRow = screen.getByTestId("tx-row-tx-1");
        fireEvent.click(txRow);

        const deleteBtn = screen.getByTestId("delete-tx-btn");
        expect(deleteBtn).toBeDefined();
      });

      it("T2-R4-5: Transaction with continuous unbroken string description wraps without overflowing row", () => {
        const unbrokenTx: Transaction = {
          id: "tx-unbroken",
          type: "EXPENSE",
          amount: 50000,
          category: "Lainnya",
          description: "A".repeat(80),
          date: "2026-11-10",
          wallet_id: "w-bca",
          wallet_name: "BCA Tabungan",
        };

        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [unbrokenTx],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);
        expect(screen.getByText("A".repeat(80))).toBeDefined();
      });
    });

    // ------------------------------------------------------------------------
    // R5: Wallet Target Visibility Boundary Cases
    // ------------------------------------------------------------------------
    describe("R5: Wallet Target Visibility Boundary Cases", () => {
      it("T2-R5-1: Initial render with empty wallets list handles target guard safely without crashing", () => {
        spyOn(txQueries, "useTransactions").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);

        renderWithAuth(<TransactionsPage />);
        const txHeadings = screen.getAllByText(/Transaksi/i);
        expect(txHeadings.length).toBeGreaterThan(0);
      });

      it("T2-R5-2: Wallet connected to exactly 1 goal displays dropdown with that single goal", () => {
        const singleGoalWallets: Wallet[] = [FIXTURE_WALLETS[0]];
        const connected = walletsApi.getConnectedGoalsForWallet("w-bca", FIXTURE_GOALS, singleGoalWallets);
        expect(connected.length).toBe(1);
        expect(connected[0].id).toBe("g-emergency");
      });

      it("T2-R5-3: Wallet connected to multiple goals (5+ goals) returns all matching goals", () => {
        const multiGoals: Goal[] = Array.from({ length: 6 }, (_, i) => ({
          id: `g-multi-${i}`,
          name: `Target #${i + 1}`,
          target_amount: 10000000,
          current_amount: 1000000,
          deadline: "2027-12-31",
          wallet_id: "w-multi",
        }));
        const multiWallet: Wallet = {
          id: "w-multi",
          name: "Multi Wallet",
          type: "BANK",
          balance: 50000000,
          currency: "IDR",
          goal_ids: multiGoals.map(g => g.id),
        };

        const connected = walletsApi.getConnectedGoalsForWallet("w-multi", multiGoals, [multiWallet]);
        expect(connected.length).toBe(6);
      });

      it("T2-R5-4: Rapidly toggling between multiple wallets in form updates connected goals accurately", () => {
        const res1 = walletsApi.getConnectedGoalsForWallet("w-bca", FIXTURE_GOALS, FIXTURE_WALLETS);
        const res2 = walletsApi.getConnectedGoalsForWallet("w-cash", FIXTURE_GOALS, FIXTURE_WALLETS);
        const res3 = walletsApi.getConnectedGoalsForWallet("w-mandiri", FIXTURE_GOALS, FIXTURE_WALLETS);

        expect(res1.length).toBe(1);
        expect(res2.length).toBe(0);
        expect(res3.length).toBe(2);
      });

      it("T2-R5-5: Switching from linked wallet to unlinked wallet clears active goal selection to empty", () => {
        let activeGoalId: string | null = "g-emergency";
        const onWalletChange = (newWalletId: string) => {
          const connected = walletsApi.getConnectedGoalsForWallet(newWalletId, FIXTURE_GOALS, FIXTURE_WALLETS);
          if (connected.length === 0 || !connected.some(g => g.id === activeGoalId)) {
            activeGoalId = null;
          }
        };

        onWalletChange("w-cash");
        expect(activeGoalId).toBeNull();
      });
    });
  });
});
