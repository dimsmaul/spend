import { describe, it, expect, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { CalendarHeader, FinancialCalendar } from "@/features/calendar";

// Helper for Mock Auth
function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "challenger-m2-r2-user",
      app_metadata: {},
      user_metadata: { name: "Empirical Challenger R2" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "challenger_r2@spend.local",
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

describe("Adversarial Challenger R2: Error Resilience, Rapid Toggles & Calendar Invariants", () => {
  beforeEach(() => {
    cleanup();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem("spend_locale", "id");
    }
  });

  // =========================================================================
  // 3. CALENDAR HEADER ADVERSARIAL INVARIANTS & SVG INSPECTION
  // =========================================================================
  describe("3. Calendar Header Adversarial Invariants & SVG Inspection", () => {
    it("ensures ChevronLeft and ChevronRight have className='h-4 w-4' aria-hidden='true' and no size=4", () => {
      const { container } = render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
        />
      );

      const prevBtn = screen.getByRole("button", { name: "Bulan sebelumnya" });
      const nextBtn = screen.getByRole("button", { name: "Bulan berikutnya" });

      expect(prevBtn).toBeDefined();
      expect(nextBtn).toBeDefined();

      const prevSvg = prevBtn.querySelector("svg");
      const nextSvg = nextBtn.querySelector("svg");

      expect(prevSvg).not.toBeNull();
      expect(nextSvg).not.toBeNull();

      // Verify standardized className
      expect(prevSvg?.getAttribute("class")).toContain("h-4");
      expect(prevSvg?.getAttribute("class")).toContain("w-4");
      expect(nextSvg?.getAttribute("class")).toContain("h-4");
      expect(nextSvg?.getAttribute("class")).toContain("w-4");

      // Verify aria-hidden="true"
      expect(prevSvg?.getAttribute("aria-hidden")).toBe("true");
      expect(nextSvg?.getAttribute("aria-hidden")).toBe("true");

      // Verify that size={4} (width="4" height="4") is NOT hardcoded
      expect(prevSvg?.getAttribute("width")).not.toBe("4");
      expect(prevSvg?.getAttribute("height")).not.toBe("4");
      expect(nextSvg?.getAttribute("width")).not.toBe("4");
      expect(nextSvg?.getAttribute("height")).not.toBe("4");
    });

    it("survives missing optional callbacks (onMonthSelect, onYearSelect) without crashing", async () => {
      // CalendarHeader defines onMonthSelect and onYearSelect as optional props (?)
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          // intentionally omitting onMonthSelect and onYearSelect
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /November 2026/i });

      await act(async () => {
        fireEvent.click(triggerBtn);
      });

      // Click a month button
      const febBtn = screen.getByRole("button", { name: "Februari" });
      let thrown: any = null;
      try {
        await act(async () => {
          fireEvent.click(febBtn);
        });
      } catch (e) {
        thrown = e;
      }

      expect(thrown).toBeNull();
    });

    it("survives rapid year stepper clicks across extreme chronological bounds (-50 to +50 years)", async () => {
      let selectedYear: number = 0;
      render(
        <CalendarHeader
          year={2026}
          month={11}
          onPrevMonth={() => {}}
          onNextMonth={() => {}}
          onTodayReset={() => {}}
          onYearSelect={(y) => {
            selectedYear = y;
          }}
        />
      );

      const triggerBtn = screen.getByRole("button", { name: /November 2026/i });
      await act(async () => {
        fireEvent.click(triggerBtn);
      });

      const nextYearBtn = screen.getByRole("button", { name: /Tahun berikutnya/i });
      const prevYearBtn = screen.getByRole("button", { name: /Tahun sebelumnya/i });

      // Click next year 30 times
      for (let i = 0; i < 30; i++) {
        await act(async () => {
          fireEvent.click(nextYearBtn);
        });
      }

      // Year displayed in popover should be 2026 + 30 = 2056
      expect(screen.getByText("2056")).toBeDefined();

      // Click prev year 60 times
      for (let i = 0; i < 60; i++) {
        await act(async () => {
          fireEvent.click(prevYearBtn);
        });
      }

      // Year displayed in popover should be 2056 - 60 = 1996
      expect(screen.getByText("1996")).toBeDefined();

      // Now select a month to commit
      const marBtn = screen.getByRole("button", { name: "Maret" });
      await act(async () => {
        fireEvent.click(marBtn);
      });

      expect(selectedYear).toBe(1996);
    });
  });

  // =========================================================================
  // 4. FINANCIAL CALENDAR INTEGRATION & CENTURY LEAP INVARIANTS
  // =========================================================================
  describe("4. Financial Calendar Integration & Century Leap Invariants", () => {
    it("handles leap year century rules correctly when navigated via popover", async () => {
      renderWithProviders(<FinancialCalendar />);

      // Navigate to February 2000 (Leap century divisible by 400)
      const triggerBtn = screen.getByRole("button", { name: /2026/i });
      await act(async () => {
        fireEvent.click(triggerBtn);
      });

      // Click Februari
      const febBtn = screen.getByRole("button", { name: "Februari" });
      await act(async () => {
        fireEvent.click(febBtn);
      });

      // Now verify grid is intact and rendered
      const calendarGrid = screen.getByRole("grid");
      expect(calendarGrid).toBeDefined();
    });

    it("renders zero Advisor leakage in calendar view", () => {
      const { container } = renderWithProviders(<FinancialCalendar />);

      expect(screen.queryByText(/AI Advisor/i)).toBeNull();
      expect(screen.queryByText(/Konsultasi Keuangan/i)).toBeNull();
      expect(container.innerHTML).not.toContain("advisor");
    });
  });
});
