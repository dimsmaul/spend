import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { RecurringPage } from "@/features/recurring";
import * as recurringQueries from "@/features/recurring/query/queries";
import * as walletsQueries from "@/features/wallets/query/queries";

function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "challenger-m2-r2-2-user",
      app_metadata: {},
      user_metadata: { name: "Adversarial Challenger R2" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "adversary@spend.local",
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
      mutations: { retry: false },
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

const MOCK_RULES = [
  {
    id: "rule-1-netflix",
    user_id: "u-adv-1",
    name: "Netflix Standard",
    amount: 120000,
    category: "Hiburan",
    wallet_id: "w-1",
    wallet_name: "Dompet Digital",
    interval: "MONTHLY" as const,
    next_due_date: "2026-11-20",
    is_paused: false,
  },
  {
    id: "rule-2-gym",
    user_id: "u-adv-1",
    name: "Gym Membership",
    amount: 350000,
    category: "Kesehatan",
    wallet_id: "w-1",
    wallet_name: "BCA Tabungan",
    interval: "MONTHLY" as const,
    next_due_date: "2026-11-25",
    is_paused: true,
  },
  {
    id: "rule-3-cloud",
    user_id: "u-adv-1",
    name: "Cloud Storage",
    amount: 30000,
    category: "Tagihan",
    wallet_id: "w-2",
    wallet_name: "Kartu Kredit",
    interval: "YEARLY" as const,
    next_due_date: "2027-01-15",
    is_paused: false,
  },
];

describe("Adversarial Verification Suite: Recurring Mutation Rejections & Calendar Invariants (M2-R2-2)", () => {
  let unhandledRejections: any[] = [];
  const rejectionHandler = (event: any) => {
    unhandledRejections.push(event.reason || event);
  };

  beforeEach(() => {
    cleanup();
    unhandledRejections = [];
    if (typeof window !== "undefined") {
      window.addEventListener("unhandledrejection", rejectionHandler);
    }
    if (typeof process !== "undefined" && process.on) {
      process.on("unhandledRejection", rejectionHandler);
    }
  });

  afterEach(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("unhandledrejection", rejectionHandler);
    }
    if (typeof process !== "undefined" && process.removeListener) {
      process.removeListener("unhandledRejection", rejectionHandler);
    }
    cleanup();
  });

  // =========================================================================
  // Adversarial Group 1: Mutation Rejection Diversity & Zero-Leak Invariants
  // =========================================================================
  describe("Adversarial Group 1: Mutation Rejection Diversity & Zero-Leak Invariants", () => {
    it("safely swallows Error('Network offline') and produces zero unhandled promise rejections", async () => {
      const failingMutate = spyOn(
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
        mutateAsync: failingMutate,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const toggleBtn = screen.getByTestId("recurring-toggle-rule-1-netflix");
      fireEvent.click(toggleBtn);

      // Allow tick for microtasks
      await new Promise((r) => setTimeout(r, 50));

      expect(failingMutate).toHaveBeenCalledTimes(1);
      expect(failingMutate).toHaveBeenCalledWith({ id: "rule-1-netflix", isPaused: true });
      expect(unhandledRejections.length).toBe(0);
    });

    it("safely swallows string rejections (e.g. 'Server 500 Internal Error')", async () => {
      const failingMutate = spyOn(
        { mutateAsync: async () => { throw "Server 500 Internal Error"; } },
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
        mutateAsync: failingMutate,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const toggleBtn = screen.getByTestId("recurring-toggle-rule-2-gym");
      fireEvent.click(toggleBtn);

      await new Promise((r) => setTimeout(r, 50));

      expect(failingMutate).toHaveBeenCalledTimes(1);
      expect(failingMutate).toHaveBeenCalledWith({ id: "rule-2-gym", isPaused: false });
      expect(unhandledRejections.length).toBe(0);
    });

    it("safely swallows Supabase PostgrestError objects ({ code: 'PGRST301', message: 'JWT Expired' })", async () => {
      const failingMutate = spyOn(
        {
          mutateAsync: async () => {
            const err = new Error("JWT Expired");
            (err as any).code = "PGRST301";
            throw err;
          },
        },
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
        mutateAsync: failingMutate,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const toggleBtn = screen.getByTestId("recurring-toggle-rule-3-cloud");
      fireEvent.click(toggleBtn);

      await new Promise((r) => setTimeout(r, 50));

      expect(failingMutate).toHaveBeenCalledTimes(1);
      expect(failingMutate).toHaveBeenCalledWith({ id: "rule-3-cloud", isPaused: true });
      expect(unhandledRejections.length).toBe(0);
    });

    it("safely handles DOMException AbortError timeouts without leaking unhandled rejections", async () => {
      const abortError = new DOMException("The user aborted a request.", "AbortError");
      const failingMutate = spyOn(
        { mutateAsync: async () => { throw abortError; } },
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
        mutateAsync: failingMutate,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const toggleBtn = screen.getByTestId("recurring-toggle-rule-1-netflix");
      fireEvent.click(toggleBtn);

      await new Promise((r) => setTimeout(r, 50));

      expect(failingMutate).toHaveBeenCalledTimes(1);
      expect(unhandledRejections.length).toBe(0);
    });
  });

  // =========================================================================
  // Adversarial Group 2: Rapid Toggles, Race Conditions & State Recovery
  // =========================================================================
  describe("Adversarial Group 2: Rapid Toggles, Race Conditions & State Recovery", () => {
    it("handles recovery: fails on first attempt, then succeeds on retry", async () => {
      let callCount = 0;
      const mutateSpy = spyOn(
        {
          mutateAsync: async (_payload: any) => {
            callCount++;
            if (callCount === 1) {
              throw new Error("Temporary connection reset");
            }
            return;
          },
        },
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
        mutateAsync: mutateSpy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const toggleBtn = screen.getByTestId("recurring-toggle-rule-1-netflix");

      // First click: fails
      fireEvent.click(toggleBtn);
      await new Promise((r) => setTimeout(r, 30));
      expect(callCount).toBe(1);
      expect(unhandledRejections.length).toBe(0);

      // Second click: succeeds
      fireEvent.click(toggleBtn);
      await new Promise((r) => setTimeout(r, 30));
      expect(callCount).toBe(2);
      expect(unhandledRejections.length).toBe(0);
    });

    it("handles multiple rules toggled sequentially without cross-talk", async () => {
      const calls: any[] = [];
      const mutateSpy = spyOn(
        {
          mutateAsync: async (payload: any) => {
            calls.push(payload);
          },
        },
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
        mutateAsync: mutateSpy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      fireEvent.click(screen.getByTestId("recurring-toggle-rule-1-netflix"));
      fireEvent.click(screen.getByTestId("recurring-toggle-rule-2-gym"));
      fireEvent.click(screen.getByTestId("recurring-toggle-rule-3-cloud"));

      await new Promise((r) => setTimeout(r, 50));

      expect(calls).toEqual([
        { id: "rule-1-netflix", isPaused: true },
        { id: "rule-2-gym", isPaused: false },
        { id: "rule-3-cloud", isPaused: true },
      ]);
    });
  });

});
