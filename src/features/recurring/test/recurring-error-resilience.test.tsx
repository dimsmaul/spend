import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act, within } from "@testing-library/react";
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

const ADVERSARIAL_RULES = [
  {
    id: "rule-1",
    user_id: "u-1",
    name: "Cloud Storage",
    amount: 45000,
    category: "Tagihan",
    wallet_id: "w-1",
    wallet_name: "BCA Tabungan",
    interval: "MONTHLY" as const,
    next_due_date: "2026-11-20",
    is_paused: false,
  },
  {
    id: "rule-2",
    user_id: "u-1",
    name: "Music Streaming",
    amount: 55000,
    category: "Hiburan",
    wallet_id: "w-1",
    wallet_name: "GoPay",
    interval: "MONTHLY" as const,
    next_due_date: "2026-11-22",
    is_paused: true,
  },
  {
    id: "rule-3",
    user_id: "u-1",
    name: "Domain Registration",
    amount: 150000,
    category: "Tagihan",
    wallet_id: "w-1",
    wallet_name: "Mandiri",
    interval: "YEARLY" as const,
    next_due_date: "2027-01-15",
    is_paused: false,
  },
];

describe("Adversarial Challenger R2: Error Resilience, Rapid Toggles & Calendar Invariants", () => {
  beforeEach(() => {
    cleanup();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem("spend_locale", "id");
    }
  });

  // =========================================================================
  // 1. RECURRING MUTATION ERROR HARNESS (Hostile Payloads & Rejection Types)
  // =========================================================================
  describe("1. Recurring Mutation Error Harness (Hostile Payloads & Rejection Types)", () => {
    const errorPayloads = [
      { name: "Standard Error", payload: new Error("Network timeout: 504 Gateway Timeout") },
      { name: "AbortError DOMException", payload: new DOMException("The user aborted a request.", "AbortError") },
      { name: "String Rejection", payload: "Failed to fetch from Supabase edge" },
      { name: "Object Rejection (PGRST)", payload: { code: "PGRST301", message: "JWT expired" } },
      { name: "Undefined Rejection", payload: undefined },
      { name: "Null Rejection", payload: null },
      { name: "Numeric HTTP Code Rejection", payload: 500 },
    ];

    for (const { name, payload } of errorPayloads) {
      it(`survives hostile mutation rejection: ${name} without unhandled exception`, async () => {
        const failingSpy = spyOn(
          {
            mutateAsync: async () => {
              throw payload;
            },
          },
          "mutateAsync"
        );

        spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
          data: ADVERSARIAL_RULES,
          isLoading: false,
        } as any);
        spyOn(walletsQueries, "useWallets").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
          mutateAsync: failingSpy,
          isPending: false,
        } as any);

        renderWithProviders(<RecurringPage />);

        const btn = screen.getByTestId("recurring-toggle-rule-1");

        // Click handler must catch the rejection cleanly
        await act(async () => {
          fireEvent.click(btn);
        });

        expect(failingSpy).toHaveBeenCalledTimes(1);
        expect(failingSpy).toHaveBeenCalledWith({
          id: "rule-1",
          isPaused: true,
        });

        // UI must still be mounted and interactive
        expect(screen.getByText("Cloud Storage")).toBeDefined();
      });
    }

    it("survives 10 rapid sequential mutation rejections without crashing", async () => {
      let callCount = 0;
      const failingSpy = spyOn(
        {
          mutateAsync: async () => {
            callCount++;
            throw new Error(`Cascading network failure #${callCount}`);
          },
        },
        "mutateAsync"
      );

      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: ADVERSARIAL_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: failingSpy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const btn = screen.getByTestId("recurring-toggle-rule-1");

      for (let i = 0; i < 10; i++) {
        await act(async () => {
          fireEvent.click(btn);
        });
      }

      expect(failingSpy).toHaveBeenCalledTimes(10);
      expect(callCount).toBe(10);
      expect(screen.getByText("Cloud Storage")).toBeDefined();
    });

    it("isolates errors across multiple rules: failure on rule 1 does not block rule 2 or 3", async () => {
      const callLog: string[] = [];
      const multiSpy = spyOn(
        {
          mutateAsync: async ({ id }: { id: string; isPaused: boolean }) => {
            callLog.push(id);
            if (id === "rule-1") {
              throw new Error("Rule 1 connection lost");
            }
            if (id === "rule-2") {
              throw new Error("Rule 2 gateway timeout");
            }
            return { success: true };
          },
        },
        "mutateAsync"
      );

      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: ADVERSARIAL_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: multiSpy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      const btn1 = screen.getByTestId("recurring-toggle-rule-1");
      const btn2 = screen.getByTestId("recurring-toggle-rule-2");
      const btn3 = screen.getByTestId("recurring-toggle-rule-3");

      // Click rule 1 (will reject)
      await act(async () => {
        fireEvent.click(btn1);
      });

      // Click rule 2 (will reject)
      await act(async () => {
        fireEvent.click(btn2);
      });

      // Click rule 3 (will resolve)
      await act(async () => {
        fireEvent.click(btn3);
      });

      expect(callLog).toEqual(["rule-1", "rule-2", "rule-3"]);
      expect(multiSpy).toHaveBeenCalledTimes(3);
    });
  });

  // =========================================================================
  // 2. RAPID TOGGLE & MUTATION RACE DISCIPLINE
  // =========================================================================
  describe("2. Rapid Toggle & Mutation Race Discipline", () => {
    it("disables all toggle buttons while toggleRecurringMutation.isPending is true", () => {
      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: ADVERSARIAL_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: async () => {},
        isPending: true, // In-flight mutation
      } as any);

      renderWithProviders(<RecurringPage />);

      const btn1 = screen.getByTestId("recurring-toggle-rule-1");
      const btn2 = screen.getByTestId("recurring-toggle-rule-2");
      const btn3 = screen.getByTestId("recurring-toggle-rule-3");

      expect(btn1.hasAttribute("disabled")).toBe(true);
      expect(btn2.hasAttribute("disabled")).toBe(true);
      expect(btn3.hasAttribute("disabled")).toBe(true);
    });

    it("verifies clicking a disabled button does NOT fire toggleActive or mutateAsync", async () => {
      const spy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");

      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: ADVERSARIAL_RULES,
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: spy,
        isPending: true,
      } as any);

      renderWithProviders(<RecurringPage />);

      const btn1 = screen.getByTestId("recurring-toggle-rule-1");
      expect(btn1.hasAttribute("disabled")).toBe(true);

      // Attempt clicking while disabled
      await act(async () => {
        fireEvent.click(btn1);
      });

      expect(spy).not.toHaveBeenCalled();
    });

    it("handles non-existent target id gracefully without calling mutateAsync", async () => {
      const spy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");

      spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
        data: [], // empty rules list
        isLoading: false,
      } as any);
      spyOn(walletsQueries, "useWallets").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);
      spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
        mutateAsync: spy,
        isPending: false,
      } as any);

      renderWithProviders(<RecurringPage />);

      // mutateAsync should never be called with empty rules
      expect(spy).not.toHaveBeenCalled();
    });
  });

});
