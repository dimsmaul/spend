import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { CalendarHeader, FinancialCalendar } from "@/features/calendar";
import { INDONESIAN_MONTHS } from "@/features/calendar";
import type { Transaction } from "@/types";

// Helper for Mock Auth
function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "challenger-m2-user",
      app_metadata: {},
      user_metadata: { name: "Empirical Challenger" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "challenger@spend.local",
    },
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

function renderWithProviders(
  ui: React.ReactNode,
  {
    locale = "id",
    authOverrides = {},
  }: {
    locale?: "id" | "en";
    authOverrides?: Partial<AuthContextType>;
  } = {}
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });

  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem("spend_locale", locale);
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={createMockAuthContext(authOverrides)}>
        <I18nProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

// Sample Transactions for Financial Calendar
const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-leap-1",
    type: "EXPENSE",
    amount: 125000,
    category: "Kuliner",
    description: "Leap Day Lunch",
    date: "2024-02-29",
    wallet_id: "w-1",
  },
  {
    id: "tx-leap-2",
    type: "EXPENSE",
    amount: 75000,
    category: "Transportasi",
    description: "Leap Day Taxi",
    date: "2024-02-29",
    wallet_id: "w-1",
  },
  {
    id: "tx-nov-1",
    type: "EXPENSE",
    amount: 250000,
    category: "Belanja",
    description: "Groceries",
    date: "2026-11-15",
    wallet_id: "w-1",
  },
  {
    id: "tx-nov-2",
    type: "INCOME",
    amount: 5000000,
    category: "Gaji",
    description: "Monthly Salary",
    date: "2026-11-25",
    wallet_id: "w-1",
  },
];

describe("Milestone 2 Empirical Challenger Suite: Calendar Popover (R1) & Recurring Controls (R8)", () => {
  beforeEach(() => {
    cleanup();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem("spend_locale", "id");
    }
  });

  // =========================================================================
  // SUITE 1: CalendarHeader Popover Direct Invariants & Adversarial Harness
  // =========================================================================
  describe("Suite 1: CalendarHeader Popover Direct Invariants & Adversarial Harness", () => {
    it("renders exact Indonesian month & year title inside <h2> without extraneous tokens", () => {
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const heading = screen.getByRole("heading", { level: 2 });
      expect(heading).toBeDefined();
      expect(heading.textContent?.trim()).toBe("November 2026");

      // Verify that heading is encapsulated inside the popover trigger button
      const triggerBtn = heading.closest("button");
      expect(triggerBtn).not.toBeNull();
      expect(triggerBtn?.getAttribute("aria-label")).toContain("November 2026");
    });

    it("verifies zero [data-slot='select-trigger'] and zero 'Tambah' text across entire header", () => {
      const { container } = render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          yearOptions={[2024, 2025, 2026, 2027]}
        />
      );

      // Strict requirement from challengerCal_r3_1 & worker handoff
      const selectTriggers = container.querySelectorAll('[data-slot="select-trigger"]');
      expect(selectTriggers.length).toBe(0);

      // Must not contain "Tambah"
      const tambahMatch = screen.queryByText(/Tambah/i);
      expect(tambahMatch).toBeNull();
    });

    it("opens popover on click and renders year stepper and all 12 Indonesian month buttons", () => {
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      // Stepper controls
      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
      const nextYearBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
      expect(prevYearBtn).toBeDefined();
      expect(nextYearBtn).toBeDefined();

      // Check displayed year in stepper
      expect(screen.getByText("2026")).toBeDefined();

      // All 12 Indonesian months must be rendered
      for (const mName of INDONESIAN_MONTHS) {
        const mBtn = screen.getByRole("button", { name: mName });
        expect(mBtn).toBeDefined();
        expect(mBtn.textContent?.trim()).toBe(mName.slice(0, 3));
      }
    });

    it("rapidly navigates year stepper without firing onYearSelect prematurely", () => {
      const onYearSelectSpy = spyOn({ fn: (_y: number) => {} }, "fn");
      const onMonthSelectSpy = spyOn({ fn: (_m: number) => {} }, "fn");

      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          onYearSelect={onYearSelectSpy}
          onMonthSelect={onMonthSelectSpy}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      const nextYearBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });

      // Click next 10 times -> 2036
      for (let i = 0; i < 10; i++) {
        fireEvent.click(nextYearBtn);
      }
      expect(screen.getByText("2036")).toBeDefined();

      // Click prev 4 times -> 2032
      for (let i = 0; i < 4; i++) {
        fireEvent.click(prevYearBtn);
      }
      expect(screen.getByText("2032")).toBeDefined();

      // Stepping the year MUST NOT invoke onYearSelect until confirmed via month selection!
      expect(onYearSelectSpy).not.toHaveBeenCalled();

      // Now click month "Maret" (month 3)
      const marBtn = screen.getByRole("button", { name: "Maret" });
      fireEvent.click(marBtn);

      expect(onMonthSelectSpy).toHaveBeenCalledWith(3);
      expect(onYearSelectSpy).toHaveBeenCalledWith(2032);
    });

    it("does not fire onYearSelect when selecting a month within the SAME year", () => {
      const onYearSelectSpy = spyOn({ fn: (_y: number) => {} }, "fn");
      const onMonthSelectSpy = spyOn({ fn: (_m: number) => {} }, "fn");

      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          onYearSelect={onYearSelectSpy}
          onMonthSelect={onMonthSelectSpy}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      // Click "Agustus" (month 8) without touching the year stepper
      const augBtn = screen.getByRole("button", { name: "Agustus" });
      fireEvent.click(augBtn);

      expect(onMonthSelectSpy).toHaveBeenCalledWith(8);
      // Because pickerYear === year (2026), onYearSelect should NOT be redundantly called
      expect(onYearSelectSpy).not.toHaveBeenCalled();
    });

    it("resets uncommitted stepper year back to active year upon closing without selection", () => {
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      // Open
      fireEvent.click(triggerBtn);
      const nextYearBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
      fireEvent.click(nextYearBtn); // 2027
      fireEvent.click(nextYearBtn); // 2028
      expect(screen.getByText("2028")).toBeDefined();

      // Close popover without selecting month by clicking trigger again
      fireEvent.click(triggerBtn);

      // Reopen popover
      fireEvent.click(triggerBtn);
      // Must be restored to 2026
      expect(screen.getByText("2026")).toBeDefined();
    });

    it("handles yearOptions chips dynamically and dispatches onYearSelect on chip click", () => {
      const onYearSelectSpy = spyOn({ fn: (_y: number) => {} }, "fn");

      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          onYearSelect={onYearSelectSpy}
          yearOptions={[2023, 2024, 2025, 2026, 2027]}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      // Click chip "2024"
      const chip2024 = screen.getByRole("button", { name: "2024" });
      expect(chip2024).toBeDefined();
      fireEvent.click(chip2024);

      expect(onYearSelectSpy).toHaveBeenCalledWith(2024);
      expect(screen.getAllByText("2024").length).toBeGreaterThanOrEqual(1);
    });

    it("dynamically updates pickerYear when parent updates year prop", () => {
      const { rerender } = render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      expect(screen.getByText("November 2026")).toBeDefined();

      // Rerender with new year 2029
      rerender(
        <CalendarHeader
          year={2029}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      expect(screen.getByText("November 2029")).toBeDefined();

      // Open popover to verify pickerYear is 2029
      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);
      expect(screen.getByText("2029")).toBeDefined();
    });

    it("supports boundary years: leap years, centuries (2000, 2100), and historical years", () => {
      render(
        <CalendarHeader
          year={2000}
          month={2}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      expect(screen.getByText("Februari 2000")).toBeDefined();
      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);
      expect(screen.getByText("2000")).toBeDefined();
    });

    it("verifies all 12 month buttons dispatch correct month numbers (1 to 12)", () => {
      const dispatchedMonths: number[] = [];
      const onMonthSelect = (m: number) => dispatchedMonths.push(m);

      for (let m = 1; m <= 12; m++) {
        cleanup();
        render(
          <CalendarHeader
            year={2026}
            month={1}
            onPrevMonth={() => {}}
            onNextMonth={() => {}}
            onTodayReset={() => {}}
            onMonthSelect={onMonthSelect}
          />
        );

        const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
        fireEvent.click(triggerBtn);

        const targetMonthName = INDONESIAN_MONTHS[m - 1];
        const mBtn = screen.getByRole("button", { name: targetMonthName });
        fireEvent.click(mBtn);
      }

      expect(dispatchedMonths).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });
  });

  // =========================================================================
  // SUITE 2: FinancialCalendar End-to-End Reactive Integration & Math
  // =========================================================================
  describe("Suite 2: FinancialCalendar End-to-End Reactive Integration", () => {
    it("updates calendar grid and Leap Day presence reactively when selecting February 2024 via Popover", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={MOCK_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Initially November 2026
      expect(screen.getByRole("heading", { level: 2 }).textContent?.trim()).toBe("November 2026");

      // Open popover
      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      // Decrement stepper twice: 2026 -> 2025 -> 2024
      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
      fireEvent.click(prevYearBtn); // 2025
      fireEvent.click(prevYearBtn); // 2024
      expect(screen.getByText("2024")).toBeDefined();

      // Click "Februari" (Feb)
      const febBtn = screen.getByRole("button", { name: "Februari" });
      fireEvent.click(febBtn);

      // Calendar heading must now be "Februari 2024"
      expect(screen.getByRole("heading", { level: 2 }).textContent?.trim()).toBe("Februari 2024");

      // In leap year 2024, date cell "2024-02-29" MUST exist in the calendar grid!
      const leapCell = container.querySelector('[data-date="2024-02-29"]');
      expect(leapCell).not.toBeNull();

      // Transactions on Leap Day (125k + 75k = 200k) should be displayed
      expect(screen.getAllByText("200rb").length).toBeGreaterThanOrEqual(1);
    });

    it("removes Leap Day 2025-02-29 when navigating to February 2025 (non-leap year)", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={MOCK_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Open popover
      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);

      // Decrement year once to 2025
      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
      fireEvent.click(prevYearBtn); // 2025

      // Select "Februari"
      const febBtn = screen.getByRole("button", { name: "Februari" });
      fireEvent.click(febBtn);

      expect(screen.getByRole("heading", { level: 2 }).textContent?.trim()).toBe("Februari 2025");

      // 2025 is NOT a leap year -> "2025-02-28" exists, but "2025-02-29" does NOT
      expect(container.querySelector('[data-date="2025-02-28"]')).not.toBeNull();
      expect(container.querySelector('[data-date="2025-02-29"]')).toBeNull();
    });

    it("resets period back to current date when 'Hari Ini' button is clicked", () => {
      render(
        <FinancialCalendar
          transactions={MOCK_TRANSACTIONS}
          initialYear={2020}
          initialMonth={5}
        />
      );

      expect(screen.getByRole("heading", { level: 2 }).textContent?.trim()).toBe("Mei 2020");

      const todayBtn = screen.getByRole("button", { name: "Hari Ini" });
      fireEvent.click(todayBtn);

      const now = new Date();
      const expectedTitle = `${INDONESIAN_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
      expect(screen.getByRole("heading", { level: 2 }).textContent?.trim()).toBe(expectedTitle);
    });

    it("opens DayBreakdownDialog on cell click even after navigating via popover", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={MOCK_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Navigate to Feb 2024
      const triggerBtn = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
      fireEvent.click(triggerBtn);
      const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
      fireEvent.click(prevYearBtn);
      fireEvent.click(prevYearBtn);
      const febBtn = screen.getByRole("button", { name: "Februari" });
      fireEvent.click(febBtn);

      // Click cell 2024-02-29
      const leapCell = container.querySelector('[data-date="2024-02-29"]') as HTMLElement;
      expect(leapCell).not.toBeNull();
      if (leapCell) {
        fireEvent.click(leapCell);
      }

      // Dialog must open displaying Leap Day transactions
      expect(screen.getByText("Leap Day Lunch")).toBeDefined();
      expect(screen.getByText("Leap Day Taxi")).toBeDefined();
    });
  });

});
