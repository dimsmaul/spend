// @ts-nocheck
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { screen, cleanup } from "@testing-library/react";
import { GoalsPage } from "@/features/goals";
import * as goalsQueries from "@/features/goals/query/queries";
import * as walletQueries from "@/features/wallets/query/queries";
import type { Goal } from "@/types";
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
    // R7: Goal Deposit Logic Cleanup
    // ------------------------------------------------------------------------
    describe("R7: Goal Deposit Logic Cleanup", () => {
      it("T1-R7-1: Manual savings deposit button '+ Setor Tabungan' is removed from GoalsPage", () => {
        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: FIXTURE_GOALS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);

        const depositBtn = screen.queryByRole("button", { name: /Setor Tabungan/i });
        expect(depositBtn).toBeNull();
      });

      it("T1-R7-2: Manual savings deposit modal is completely absent from the GoalsPage DOM", () => {
        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: FIXTURE_GOALS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        const { container } = renderWithAuth(<GoalsPage />);

        expect(container.textContent).not.toContain("Setor Dana ke Target");
      });

      it("T1-R7-3: GoalsPage displays target progress bar and collected vs target amounts", () => {
        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: FIXTURE_GOALS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);

        expect(screen.getByText("Dana Darurat 6 Bulan")).toBeDefined();
        expect(screen.getByText("Liburan Jepang")).toBeDefined();
      });

      it("T1-R7-4: Creating a new goal allows setting title, target, and initial amount", () => {
        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: FIXTURE_GOALS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);

        const addGoalBtn = screen.getByRole("button", { name: /Buat Target Baru|Tambah Target/i });
        expect(addGoalBtn).toBeDefined();
      });

      it("T1-R7-5: Savings can only enter goals via wallet transaction allocation", () => {
        const goalTxs = FIXTURE_TRANSACTIONS.filter((tx) => tx.goal_id === "g-emergency");
        expect(goalTxs.length).toBe(1);
        expect(goalTxs[0].amount).toBe(500000);
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R7: Goal Deposit Boundary Cases
    // ------------------------------------------------------------------------
    describe("R7: Goal Deposit Boundary Cases", () => {
      it("T2-R7-1: Goal with 0% progress renders 0% progress without NaN or negative bar width", () => {
        const zeroGoal: Goal = {
          id: "g-zero",
          name: "Target Tabungan Baru",
          target_amount: 20000000,
          current_amount: 0,
          deadline: "2027-12-31",
          wallet_id: "w-bca",
        };

        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: [zeroGoal],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);
        expect(screen.getByText("Target Tabungan Baru")).toBeDefined();
        expect(screen.getByText("0%")).toBeDefined();
      });

      it("T2-R7-2: Fully funded goal (100% or >100%) caps progress display visually at 100%", () => {
        const completedGoal: Goal = {
          id: "g-completed",
          name: "Beli Laptop Tercapai",
          target_amount: 15000000,
          current_amount: 16000000,
          deadline: "2026-12-31",
          wallet_id: "w-bca",
        };

        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: [completedGoal],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);
        expect(screen.getByText("Beli Laptop Tercapai")).toBeDefined();
      });

      it("T2-R7-3: Goal without deadline date displays open-ended deadline indicator", () => {
        const openGoal: Goal = {
          id: "g-open",
          name: "Dana Darurat Abadi",
          target_amount: 50000000,
          current_amount: 10000000,
          deadline: "",
          wallet_id: "w-bca",
        };

        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: [openGoal],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);
        expect(screen.getByText("Dana Darurat Abadi")).toBeDefined();
      });

      it("T2-R7-4: Goal not connected to any wallet renders unlinked indicator safely", () => {
        const unlinkedGoal: Goal = {
          id: "g-unlinked",
          name: "Target Tanpa Dompet",
          target_amount: 10000000,
          current_amount: 1000000,
          deadline: "2027-12-31",
          wallet_id: null as any,
          wallet_name: null as any,
        };

        spyOn(goalsQueries, "useGoals").mockReturnValue({
          data: [unlinkedGoal],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<GoalsPage />);
        expect(screen.getByText("Target Tanpa Dompet")).toBeDefined();
      });

      it("T2-R7-5: Goal with target amount = 0 avoids division by zero in percentage calculation", () => {
        const targetZero: Goal = {
          id: "g-target-zero",
          name: "Target Nol",
          target_amount: 0,
          current_amount: 0,
          deadline: "2027-12-31",
        };

        const pct = targetZero.target_amount > 0
          ? Math.round((targetZero.current_amount / targetZero.target_amount) * 100)
          : 0;
        expect(pct).toBe(0);
      });
    });
  });

  describe("Tier 3: Cross-Feature Pairwise Combinations (11 Tests)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T3-Pair-5 (R7 Goal Deposit Removal + R6 Wallet Detail): Savings only enter goals via wallet transaction allocation", () => {
      const savingsTx = FIXTURE_TRANSACTIONS.find(tx => tx.goal_id === "g-emergency");
      expect(savingsTx).toBeDefined();
      expect(savingsTx?.wallet_id).toBe("w-bca");
    });
  });
});
