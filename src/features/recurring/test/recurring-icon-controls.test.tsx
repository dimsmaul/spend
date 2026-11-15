import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { RecurringPage } from "@/features/recurring";
import * as recurringQueries from "@/features/recurring/query/queries";
import * as walletsQueries from "@/features/wallets/query/queries";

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

describe("Milestone 2 Empirical Challenger Suite: Calendar Popover (R1) & Recurring Controls (R8)", () => {
  beforeEach(() => {
    cleanup();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem("spend_locale", "id");
    }
  });

  // =========================================================================
  // SUITE 3: RecurringPage Icon-Only Controls & Mutation Invariants (R8)
  // =========================================================================
  describe("Suite 3: RecurringPage Icon-Only Controls & Mutation Invariants (R8)", () => {
    const MOCK_RULES = [
      {
        id: "rec-active",
        user_id: "u-1",
        name: "Netflix Premium",
        amount: 186000,
        category: "Hiburan",
        wallet_id: "w-1",
        wallet_name: "BCA Tabungan",
        interval: "MONTHLY" as const,
        next_due_date: "2026-11-20",
        is_paused: false,
      },
      {
        id: "rec-paused",
        user_id: "u-1",
        name: "Spotify Family",
        amount: 86000,
        category: "Hiburan",
        wallet_id: "w-1",
        wallet_name: "BCA Tabungan",
        interval: "MONTHLY" as const,
        next_due_date: "2026-11-28",
        is_paused: true,
      },
      {
        id: "rec-zero",
        user_id: "u-1",
        name: "Zero Fee Sub",
        amount: 0,
        category: "Lainnya",
        wallet_id: "w-1",
        wallet_name: "Dompet Tunai",
        interval: "YEARLY" as const,
        next_due_date: "2027-01-01",
        is_paused: false,
      },
      {
        id: "rec-huge",
        user_id: "u-1",
        name: "Apartment Rent",
        amount: 150000000,
        category: "Tagihan",
        wallet_id: "w-1",
        wallet_name: "Mandiri Payroll",
        interval: "YEARLY" as const,
        next_due_date: "2027-06-01",
        is_paused: true,
      },
    ];

    it("renders strictly icon-only buttons with zero raw text strings inside the button", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const activeBtn = screen.getByTestId("recurring-toggle-rec-active");
      const pausedBtn = screen.getByTestId("recurring-toggle-rec-paused");

      // Verify buttons have size="icon" characteristics
      expect(activeBtn.className).toContain("size-8");
      expect(pausedBtn.className).toContain("size-8");

      // Critical requirement: ZERO raw text strings inside button children
      const checkZeroRawText = (btn: HTMLElement) => {
        for (let i = 0; i < btn.childNodes.length; i++) {
          const node = btn.childNodes[i];
          if (node.nodeType === Node.TEXT_NODE) {
            expect(node.textContent?.trim()).toBe("");
          }
        }
      };

      checkZeroRawText(activeBtn);
      checkZeroRawText(pausedBtn);

      // Active button renders PauseCircle icon
      const pauseIcon = activeBtn.querySelector(".lucide-pause-circle, .lucide-pause");
      expect(pauseIcon).not.toBeNull();

      // Paused button renders PlayCircle icon
      const playIcon = pausedBtn.querySelector(".lucide-play-circle, .lucide-play");
      expect(playIcon).not.toBeNull();
    });

    it("verifies accessible aria-label and title in Indonesian locale (default)", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      renderWithProviders(<RecurringPage />, { locale: "id" });

      const activeBtn = screen.getByTestId("recurring-toggle-rec-active");
      const pausedBtn = screen.getByTestId("recurring-toggle-rec-paused");

      expect(activeBtn.getAttribute("aria-label")).toBe("Jeda");
      expect(activeBtn.getAttribute("title")).toBe("Jeda");

      expect(pausedBtn.getAttribute("aria-label")).toBe("Lanjutkan");
      expect(pausedBtn.getAttribute("title")).toBe("Lanjutkan");
    });

    it("verifies accessible aria-label and title in English locale", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      renderWithProviders(<RecurringPage />, { locale: "en" });

      const activeBtn = screen.getByTestId("recurring-toggle-rec-active");
      const pausedBtn = screen.getByTestId("recurring-toggle-rec-paused");

      expect(activeBtn.getAttribute("aria-label")).toBe("Pause");
      expect(activeBtn.getAttribute("title")).toBe("Pause");

      expect(pausedBtn.getAttribute("aria-label")).toBe("Resume");
      expect(pausedBtn.getAttribute("title")).toBe("Resume");
    });

    it("dispatches mutation with { id, isPaused } and disables button when mutation is pending", () => {
      const mutateAsyncSpy = spyOn({ fn: async (_payload: any) => {} }, "fn");
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: mutateAsyncSpy,
        isPending: false,
      } as any);

      const { rerender } = renderWithProviders(<RecurringPage />);

      const activeBtn = screen.getByTestId("recurring-toggle-rec-active");
      fireEvent.click(activeBtn);

      // Active routine was NOT paused -> toggling sets isPaused: true
      expect(mutateAsyncSpy).toHaveBeenCalledWith({ id: "rec-active", isPaused: true });

      const pausedBtn = screen.getByTestId("recurring-toggle-rec-paused");
      fireEvent.click(pausedBtn);

      // Paused routine was paused -> toggling sets isPaused: false
      expect(mutateAsyncSpy).toHaveBeenCalledWith({ id: "rec-paused", isPaused: false });

      // Test pending mutation disabling
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: mutateAsyncSpy,
        isPending: true,
      } as any);

      rerender(
        <QueryClientProvider client={new QueryClient()}>
          <AuthContext.Provider value={createMockAuthContext()}>
            <I18nProvider>
              <MemoryRouter>
                <RecurringPage />
              </MemoryRouter>
            </I18nProvider>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      const pendingBtn = screen.getByTestId("recurring-toggle-rec-active");
      expect(pendingBtn.hasAttribute("disabled")).toBe(true);
    });

    it("handles network rejection in mutateAsync gracefully without crashing event handler", async () => {
      const failingMutateSpy = spyOn(
        { mutateAsync: async () => { throw new Error("Network offline"); } },
        "mutateAsync"
      );
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: failingMutateSpy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const activeBtn = screen.getByTestId("recurring-toggle-rec-active");

      // In a resilient UI, clicking the toggle when the network fails must not throw unhandled error
      let thrownError: any = null;
      try {
        fireEvent.click(activeBtn);
      } catch (err) {
        thrownError = err;
      }

      expect(thrownError).toBeNull();
    });

    it("handles extreme amounts (Rp 0, Rp 150.000.000) and various intervals without crash", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: MOCK_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      expect(screen.getByText("Rp 0")).toBeDefined();
      expect(screen.getByText("Rp 150.000.000")).toBeDefined();
      // interval badge is translated now (locale "id" in tests), no longer the raw enum
      expect(screen.getAllByText("Tahunan").length).toBeGreaterThanOrEqual(1);
    });

    it("renders clean summary with 0 Langganan Aktif when there are 0 recurring rules", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      expect(screen.getByText(/0 Langganan Aktif/i)).toBeDefined();
      expect(screen.getByText(/Rp 0/i)).toBeDefined();
    });
  });
});
