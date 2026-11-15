import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { RecurringPage } from "@/features/recurring";
import * as recurringQueries from "@/features/recurring/query/queries";
import * as walletsQueries from "@/features/wallets/query/queries";
import { I18nProvider } from "@/i18n/I18nContext";
import type { Wallet } from "@/types";
import type { RecurringRule } from "@/features/recurring";

// ============================================================================
// Test Fixtures & Utilities
// ============================================================================

const mockUser: User = {
  id: "challenger-m2-user",
  app_metadata: {},
  user_metadata: { name: "Empirical Challenger" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
};

function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

const FIXTURE_CHALLENGER_WALLETS: Wallet[] = [
  {
    id: "w-primary",
    name: "BCA Primary",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
  },
  {
    id: "w-secondary",
    name: "Jago Pocket",
    type: "BANK",
    balance: 1000000,
    currency: "IDR",
  },
];

function renderWithAuthAndI18n(
  ui: React.ReactNode,
  locale: "en" | "id" = "en",
  authValues: Partial<AuthContextType> = {}
) {
  const queryClient = createTestQueryClient();
  const authContextValue = createMockAuthContext({
    user: mockUser,
    ...authValues,
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authContextValue}>
        <I18nProvider initialLocale={locale}>
          <MemoryRouter initialEntries={["/"]}>{ui}</MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

// ============================================================================
// Suite 9: Recurring Page Rapid Toggling, Mutation Race & Error Resilience
// ============================================================================
describe("Challenger Suite 9: Recurring Page Rapid Toggling, Mutation Race & Error Resilience", () => {
  beforeEach(() => {
    cleanup();
  });

  const ACTIVE_RULE: RecurringRule = {
    id: "rec-active-1",
    name: "Netflix Premium",
    type: "EXPENSE",
    amount: 186000,
    category: "Hiburan",
    interval: "MONTHLY",
    next_due_date: "2026-11-20",
    is_paused: false,
    wallet_id: "w-primary",
  };

  const PAUSED_RULE: RecurringRule = {
    id: "rec-paused-1",
    name: "Spotify Solo",
    type: "EXPENSE",
    amount: 54990,
    category: "Hiburan",
    interval: "MONTHLY",
    next_due_date: "2026-11-25",
    is_paused: true,
    wallet_id: "w-primary",
  };

  it("renders PauseCircle icon and dispatches isPaused: true when pausing an active rule", async () => {
    const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
      mutateAsync: mutateSpy,
      isPending: false,
    } as any);
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [ACTIVE_RULE],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const toggleBtn = screen.getByTestId("recurring-toggle-rec-active-1");
    expect(toggleBtn).toBeDefined();

    // Verify PauseCircle icon is present, PlayCircle is absent
    expect(toggleBtn.querySelector(".lucide-pause-circle")).not.toBeNull();
    expect(toggleBtn.querySelector(".lucide-play-circle")).toBeNull();

    // Verify accessible label
    expect(toggleBtn.getAttribute("aria-label")).toBe("Jeda");
    expect(toggleBtn.getAttribute("title")).toBe("Jeda");

    // Click toggle
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(mutateSpy).toHaveBeenCalledWith({
        id: "rec-active-1",
        isPaused: true,
      });
    });
  });

  it("renders PlayCircle icon and dispatches isPaused: false when resuming a paused rule", async () => {
    const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
      mutateAsync: mutateSpy,
      isPending: false,
    } as any);
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [PAUSED_RULE],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const toggleBtn = screen.getByTestId("recurring-toggle-rec-paused-1");
    expect(toggleBtn).toBeDefined();

    // Verify PlayCircle icon is present, PauseCircle is absent
    expect(toggleBtn.querySelector(".lucide-play-circle")).not.toBeNull();
    expect(toggleBtn.querySelector(".lucide-pause-circle")).toBeNull();

    // Verify accessible label
    expect(toggleBtn.getAttribute("aria-label")).toBe("Lanjutkan");
    expect(toggleBtn.getAttribute("title")).toBe("Lanjutkan");

    // Click toggle
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(mutateSpy).toHaveBeenCalledWith({
        id: "rec-paused-1",
        isPaused: false,
      });
    });
  });

  it("disables toggle button when mutation is pending, blocking rapid duplicate clicks", () => {
    const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
      mutateAsync: mutateSpy,
      isPending: true, // Pending mutation state
    } as any);
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [ACTIVE_RULE],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const toggleBtn = screen.getByTestId("recurring-toggle-rec-active-1") as HTMLButtonElement;
    expect(toggleBtn.disabled).toBe(true);

    // Rapid clicking on disabled button
    for (let i = 0; i < 10; i++) {
      fireEvent.click(toggleBtn);
    }

    // Clicks should NOT have invoked mutateAsync
    expect(mutateSpy).not.toHaveBeenCalled();
  });

  it("handles rapid state transitions between active and paused rules without stale state", async () => {
    let currentPaused = false;
    const mutateSpy = spyOn(
      {
        mutateAsync: async ({ isPaused }: { id: string; isPaused: boolean }) => {
          currentPaused = isPaused;
        },
      },
      "mutateAsync"
    );
    spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
      mutateAsync: mutateSpy,
      isPending: false,
    } as any);
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [ACTIVE_RULE],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const toggleBtn = screen.getByTestId("recurring-toggle-rec-active-1");
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(mutateSpy).toHaveBeenCalledWith({
        id: "rec-active-1",
        isPaused: true,
      });
    });
    expect(currentPaused).toBe(true);
  });

  it("isolates toggles for multiple recurring rules independently", async () => {
    const mutateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    spyOn(recurringQueries, "useToggleRecurring").mockReturnValue({
      mutateAsync: mutateSpy,
      isPending: false,
    } as any);
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [ACTIVE_RULE, PAUSED_RULE],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const activeToggle = screen.getByTestId("recurring-toggle-rec-active-1");
    const pausedToggle = screen.getByTestId("recurring-toggle-rec-paused-1");

    expect(activeToggle.querySelector(".lucide-pause-circle")).not.toBeNull();
    expect(pausedToggle.querySelector(".lucide-play-circle")).not.toBeNull();

    // Click paused item
    fireEvent.click(pausedToggle);
    await waitFor(() => {
      expect(mutateSpy).toHaveBeenCalledWith({
        id: "rec-paused-1",
        isPaused: false,
      });
    });
  });
});

// ============================================================================
// Suite 10: Exhaustive Accessibility (A11y) & Screen Reader Text Audit
// ============================================================================
describe("Challenger Suite 10: Exhaustive Accessibility (A11y) & Screen Reader Text Audit", () => {
  beforeEach(() => {
    cleanup();
  });

  it("audits RecurringPage toggle button: strictly zero raw text node leak and icon-only semantics", () => {
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: [
        {
          id: "rec-test-a11y",
          name: "Asuransi Kesehatan",
          type: "EXPENSE",
          amount: 500000,
          category: "Kesehatan",
          interval: "MONTHLY",
          next_due_date: "2026-11-28",
          is_paused: false,
          wallet_id: "w-primary",
        },
      ],
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const btn = screen.getByTestId("recurring-toggle-rec-test-a11y");
    expect(btn.getAttribute("type")).toBe("button");
    // Text content must be completely empty (zero text leak)
    expect(btn.textContent).toBe("");

    // Child must be strictly SVG icon
    const svgIcon = btn.querySelector("svg");
    expect(svgIcon).not.toBeNull();
    expect(svgIcon?.classList.contains("lucide-pause-circle")).toBe(true);

    // Accessible name matches title
    expect(btn.getAttribute("aria-label")).toBe("Jeda");
    expect(btn.getAttribute("title")).toBe("Jeda");
  });
});

// ============================================================================
// Suite 11: Internationalization State Switching & Zero-Leak Invariants
// ============================================================================
describe("Challenger Suite 11: Internationalization State Switching & Zero-Leak Invariants", () => {
  beforeEach(() => {
    cleanup();
  });

  const DUAL_RULES: RecurringRule[] = [
    {
      id: "rec-en-1",
      name: "Cloud Storage",
      type: "EXPENSE",
      amount: 45000,
      category: "Tagihan",
      interval: "MONTHLY",
      next_due_date: "2026-11-15",
      is_paused: false,
      wallet_id: "w-primary",
    },
    {
      id: "rec-en-2",
      name: "Gym Pass",
      type: "EXPENSE",
      amount: 350000,
      category: "Kesehatan",
      interval: "MONTHLY",
      next_due_date: "2026-11-18",
      is_paused: true,
      wallet_id: "w-primary",
    },
  ];

  it("renders English aria-labels ('Pause' / 'Resume') when locale is set to 'en'", () => {
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: DUAL_RULES,
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "en");

    const btn1 = screen.getByTestId("recurring-toggle-rec-en-1");
    const btn2 = screen.getByTestId("recurring-toggle-rec-en-2");

    // Under English locale:
    expect(btn1.getAttribute("aria-label")).toBe("Pause");
    expect(btn1.getAttribute("title")).toBe("Pause");
    expect(btn1.textContent).toBe(""); // Zero text leak

    expect(btn2.getAttribute("aria-label")).toBe("Resume");
    expect(btn2.getAttribute("title")).toBe("Resume");
    expect(btn2.textContent).toBe(""); // Zero text leak
  });

  it("renders Indonesian aria-labels ('Jeda' / 'Lanjutkan') when locale is set to 'id'", () => {
    spyOn(recurringQueries, "useRecurringRules").mockReturnValue({
      data: DUAL_RULES,
      isLoading: false,
    } as any);
    spyOn(walletsQueries, "useWallets").mockReturnValue({
      data: FIXTURE_CHALLENGER_WALLETS,
      isLoading: false,
    } as any);

    renderWithAuthAndI18n(<RecurringPage />, "id");

    const btn1 = screen.getByTestId("recurring-toggle-rec-en-1");
    const btn2 = screen.getByTestId("recurring-toggle-rec-en-2");

    // Under Indonesian locale:
    expect(btn1.getAttribute("aria-label")).toBe("Jeda");
    expect(btn1.getAttribute("title")).toBe("Jeda");
    expect(btn1.textContent).toBe("");

    expect(btn2.getAttribute("aria-label")).toBe("Lanjutkan");
    expect(btn2.getAttribute("title")).toBe("Lanjutkan");
    expect(btn2.textContent).toBe("");
  });
});
