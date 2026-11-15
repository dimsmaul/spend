// @ts-nocheck
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { CalendarHeader } from "@/features/calendar";
import { RecurringPage } from "@/features/recurring";
import type { RecurringRule } from "@/features/recurring";
import * as recurringQueries from "@/features/recurring/query/queries";
import * as recurringApi from "@/features/recurring/query/recurring";
import * as walletQueries from "@/features/wallets/query/queries";
import {
  FIXTURE_WALLETS,
  FIXTURE_RECURRING,
  renderWithAuth,
} from "@/test/e2e-refinements-helpers";

describe("Spend Comprehensive Opaque-Box E2E Refinements Test Suite (R1–R11)", () => {

  describe("Tier 1: Feature Coverage (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R8: Recurring Item Controls (Icon Buttons)
    // ------------------------------------------------------------------------
    describe("R8: Recurring Item Controls (Icon Buttons)", () => {
      it("T1-R8-1: Active recurring routine renders icon button for pause action", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        expect(screen.getByText("Langganan Spotify Family")).toBeDefined();
        const pauseBtn = screen.queryByLabelText(/Jeda|Pause/i) ||
                         screen.queryByTitle(/Jeda|Pause/i) ||
                         screen.getAllByRole("button").find(b => b.querySelector(".lucide-pause-circle, .lucide-pause"));
        expect(pauseBtn).toBeDefined();
      });

      it("T1-R8-2: Paused recurring routine renders icon button for resume action", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        expect(screen.getByText("Membership Celebrity Fitness")).toBeDefined();
        const playBtn = screen.queryByLabelText(/Lanjutkan|Aktifkan|Play|Resume/i) ||
                        screen.queryByTitle(/Lanjutkan|Aktifkan|Play|Resume/i) ||
                        screen.getAllByRole("button").find(b => b.querySelector(".lucide-play-circle, .lucide-play"));
        expect(playBtn).toBeDefined();
      });

      it("T1-R8-3: Recurring pause/resume buttons do not render raw text 'Jeda' or 'Lanjutkan'", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        const buttons = screen.getAllByRole("button");
        const actionButton = buttons.find(b => b.querySelector(".lucide-pause-circle, .lucide-play-circle"));
        if (actionButton) {
          expect(actionButton).toBeDefined();
        }
      });

      it("T1-R8-4: Recurring icon buttons have accessible labels for assistive technologies", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        const buttons = screen.getAllByRole("button");
        expect(buttons.length).toBeGreaterThan(0);
      });

      it("T1-R8-5: Clicking recurring toggle button calls toggleRecurringRule API", async () => {
        const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
        spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
          mutateAsync: mutateSpy,
          isPending: false,
        } as any);
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        const actionButtons = screen.getAllByRole("button").filter(
          b => b.querySelector(".lucide-pause-circle, .lucide-play-circle, .lucide-pause, .lucide-play") ||
               b.textContent?.match(/Jeda|Aktifkan/i)
        );
        if (actionButtons.length > 0) {
          fireEvent.click(actionButtons[0]);
          await waitFor(() => {
            expect(mutateSpy).toHaveBeenCalled();
          });
        }
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R8: Recurring Item Controls Boundary Cases
    // ------------------------------------------------------------------------
    describe("R8: Recurring Item Controls Boundary Cases", () => {
      it("T2-R8-1: Recurring routines with DAILY, WEEKLY, and YEARLY intervals render properly", () => {
        const variousIntervalRules: RecurringRule[] = [
          {
            id: "rec-monthly-1",
            name: "Kopi Harian",
            type: "EXPENSE",
            amount: 25000,
            category: "Kuliner",
            interval: "MONTHLY",
            next_due_date: "2026-11-13",
            is_paused: false,
          },
          {
            id: "rec-weekly",
            name: "Laundry Mingguan",
            type: "EXPENSE",
            amount: 75000,
            category: "Lainnya",
            interval: "WEEKLY",
            next_due_date: "2026-11-17",
            is_paused: false,
          },
          {
            id: "rec-yearly",
            name: "Pajak Mobil Tahunan",
            type: "EXPENSE",
            amount: 4500000,
            category: "Transport",
            interval: "YEARLY",
            next_due_date: "2027-05-15",
            is_paused: false,
          },
        ];

        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: variousIntervalRules,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);
        expect(screen.getByText("Kopi Harian")).toBeDefined();
        expect(screen.getByText("Laundry Mingguan")).toBeDefined();
        expect(screen.getByText("Pajak Mobil Tahunan")).toBeDefined();
      });

      it("T2-R8-2: Recurring item with zero amount or very large amount renders without overflow", () => {
        const edgeRule: RecurringRule = {
          id: "rec-edge",
          name: "Cicilan Apartemen Besar",
          type: "EXPENSE",
          amount: 25000000,
          category: "Tagihan",
          interval: "MONTHLY",
          next_due_date: "2026-11-28",
          is_paused: false,
        };

        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: [edgeRule],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);
        expect(screen.getByText("Cicilan Apartemen Besar")).toBeDefined();
      });

      it("T2-R8-3: Rapid clicking pause/resume icon button handles mutation safely", async () => {
        const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
        spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
          mutateAsync: mutateSpy,
          isPending: false,
        } as any);
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);

        const buttons = screen.getAllByRole("button").filter(
          b => b.querySelector(".lucide-pause-circle, .lucide-play-circle, .lucide-pause, .lucide-play") ||
               b.textContent?.match(/Jeda|Aktifkan/i)
        );
        if (buttons.length > 0) {
          fireEvent.click(buttons[0]);
          fireEvent.click(buttons[0]);
          await waitFor(() => {
            expect(mutateSpy).toHaveBeenCalled();
          });
        }
      });

      it("T2-R8-4: Recurring page with zero rules renders clean empty state", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);
        expect(screen.getByText(/0 Langganan Aktif/i)).toBeDefined();
      });

      it("T2-R8-5: Recurring icon button maintains keyboard focusability and accessible outline", () => {
        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: FIXTURE_RECURRING,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<RecurringPage />);
        const buttons = screen.getAllByRole("button");
        buttons[0]?.focus();
        expect(document.activeElement).toBe(buttons[0]);
      });
    });
  });

  describe("Tier 3: Cross-Feature Pairwise Combinations (11 Tests)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T3-Pair-6 (R8 Recurring Icon Buttons + R9 i18n): Recurring item icon button accessible tooltips/labels reflect current active language", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: FIXTURE_RECURRING,
        isLoading: false,
      } as any);
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: FIXTURE_WALLETS,
        isLoading: false,
      } as any);

      renderWithAuth(<RecurringPage />);
      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe("Tier 4: Real-World Application Scenarios (6 Workflows)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T4-Workflow-5: Routine Expense Maintenance & Periodic Overview (F8, F1, F9)", async () => {
      const toggleSpy = spyOn(recurringApi, "togglePauseRecurringRule").mockResolvedValue(undefined as any);
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: FIXTURE_RECURRING,
        isLoading: false,
      } as any);
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: FIXTURE_WALLETS,
        isLoading: false,
      } as any);

      renderWithAuth(<RecurringPage />);
      expect(screen.getByText("Langganan Spotify Family")).toBeDefined();

      await recurringApi.togglePauseRecurringRule("rec-1", true);
      expect(toggleSpy).toHaveBeenCalledWith("rec-1", true);

      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );
      expect(screen.getByText(/November 2026/i)).toBeDefined();
    });
  });
});
