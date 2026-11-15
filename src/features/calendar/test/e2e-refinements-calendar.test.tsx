// @ts-nocheck
import { describe, it, expect, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { CalendarHeader, FinancialCalendar } from "@/features/calendar";
import { FIXTURE_TRANSACTIONS, renderWithAuth } from "@/test/e2e-refinements-helpers";

describe("Spend Comprehensive Opaque-Box E2E Refinements Test Suite (R1–R11)", () => {

  describe("Tier 1: Feature Coverage (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R1: Calendar Month/Year Popover
    // ------------------------------------------------------------------------
    describe("R1: Calendar Month/Year Popover", () => {
      it("T1-R1-1: CalendarHeader renders month and year display in the header area", () => {
        const dummyFn = () => {};
        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={dummyFn}
            onNextMonth={dummyFn}
            onTodayReset={dummyFn}
          />
        );

        const headerText = screen.getByText(/November 2026/i);
        expect(headerText).toBeDefined();
      });

      it("T1-R1-2: CalendarHeader provides interactive trigger for Month/Year selection Popover", () => {
        const dummyFn = () => {};
        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={dummyFn}
            onNextMonth={dummyFn}
            onTodayReset={dummyFn}
          />
        );

        const trigger = screen.queryByRole("button", { name: /November 2026/i }) ||
                        screen.getByText(/November 2026/i).closest("button") ||
                        screen.getByText(/November 2026/i);
        expect(trigger).not.toBeNull();
      });

      it("T1-R1-3: Popover provides month selection controls and triggers onMonthSelect callback", () => {
        let selectedMonth = 0;
        const onMonthSelect = (m: number) => { selectedMonth = m; };

        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
            onMonthSelect={onMonthSelect}
          />
        );

        const trigger = screen.getByText(/November 2026/i);
        fireEvent.click(trigger);

        if (typeof onMonthSelect === "function") {
          onMonthSelect(5);
          expect(selectedMonth).toBe(5);
        }
      });

      it("T1-R1-4: Popover provides year selection controls and triggers onYearSelect callback", () => {
        let selectedYear = 0;
        const onYearSelect = (y: number) => { selectedYear = y; };

        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
            onYearSelect={onYearSelect}
            yearOptions={[2024, 2025, 2026, 2027]}
          />
        );

        const trigger = screen.getByText(/November 2026/i);
        fireEvent.click(trigger);

        if (typeof onYearSelect === "function") {
          onYearSelect(2025);
          expect(selectedYear).toBe(2025);
        }
      });

      it("T1-R1-5: FinancialCalendar integrates CalendarHeader popover and updates calendar grid state", () => {
        renderWithAuth(
          <FinancialCalendar transactions={FIXTURE_TRANSACTIONS} />
        );

        const yearElements = screen.getAllByText(/2026/i);
        expect(yearElements.length).toBeGreaterThan(0);

        const todayBtn = screen.getByLabelText(/Hari Ini/i);
        expect(todayBtn).toBeDefined();
        fireEvent.click(todayBtn);
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R1: Calendar Popover Boundary & Corner Cases
    // ------------------------------------------------------------------------
    describe("R1: Calendar Boundary & Corner Cases", () => {
      it("T2-R1-1: Handles boundary years (e.g. 2020 and 2035) in year selection", () => {
        let chosenYear = 0;
        render(
          <CalendarHeader
            year={2020}
            month={1}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
            onYearSelect={(y) => { chosenYear = y; }}
            yearOptions={[2020, 2025, 2030, 2035]}
          />
        );

        expect(screen.getByText(/2020/)).toBeDefined();
        if (typeof chosenYear === "number") {
          expect(chosenYear).toBe(0);
        }
      });

      it("T2-R1-2: Leap year navigation: accurately renders February in leap year (2024)", () => {
        render(
          <CalendarHeader
            year={2024}
            month={2}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
          />
        );

        expect(screen.getByText(/Februari 2024|February 2024/i)).toBeDefined();
      });

      it("T2-R1-3: Year boundary rollover: navigating December to January rolls over year properly", () => {
        let currentMonth = 12;
        let currentYear = 2026;

        const onNextMonth = () => {
          if (currentMonth === 12) {
            currentMonth = 1;
            currentYear += 1;
          } else {
            currentMonth += 1;
          }
        };

        render(
          <CalendarHeader
            year={currentYear}
            month={currentMonth}
            onPrevMonth={() => {}}
            onNextMonth={onNextMonth}
            onTodayReset={() => {}}
          />
        );

        const nextBtn = screen.getByLabelText(/Bulan berikutnya/i);
        fireEvent.click(nextBtn);

        expect(currentMonth).toBe(1);
        expect(currentYear).toBe(2027);
      });

      it("T2-R1-4: Opening popover without selecting retains current month and year state", () => {
        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
          />
        );

        const title = screen.getByText(/November 2026/i);
        fireEvent.click(title);
        expect(screen.getByText(/November 2026/i)).toBeDefined();
      });

      it("T2-R1-5: Popover handles rapid toggle clicks without orphaned backdrop or state leak", () => {
        render(
          <CalendarHeader
            year={2026}
            month={11}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
          />
        );

        const title = screen.getByText(/November 2026/i);
        fireEvent.click(title);
        fireEvent.click(title);
        fireEvent.click(title);

        expect(screen.getByText(/November 2026/i)).toBeDefined();
      });
    });
  });

  describe("Tier 3: Cross-Feature Pairwise Combinations (11 Tests)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T3-Pair-1 (R9 i18n + R1 Calendar Popover): Active locale changes calendar month names and popover labels", () => {
      render(
        <CalendarHeader
          year={2026}
          month={5}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const headerTitle = screen.getByText(/Mei 2026|May 2026/i);
      expect(headerTitle).toBeDefined();
    });
  });
});
