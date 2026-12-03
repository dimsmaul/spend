import { describe, it, expect, beforeEach, spyOn, afterEach } from "bun:test";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { DashboardPage } from "@/features/dashboard";
import type { Transaction, Wallet, Goal } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";
import * as goalsApi from "@/features/goals/query/goals";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";

const MOCK_WALLETS: Wallet[] = [
  {
    id: "w-linked",
    name: "Dompet Bank BCA",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    goal_ids: ["g-liburan", "g-darurat"],
  },
  {
    id: "w-unlinked",
    name: "Dompet Tunai Fisik",
    type: "CASH",
    balance: 200000,
    currency: "IDR",
    goal_ids: [],
  },
  {
    id: "w-single-linked",
    name: "Dompet E-Wallet",
    type: "E_WALLET",
    balance: 750000,
    currency: "IDR",
    goal_ids: ["g-darurat"],
  },
];

const MOCK_GOALS: Goal[] = [
  {
    id: "g-liburan",
    name: "Liburan Jepang",
    target_amount: 25000000,
    current_amount: 10000000,
    icon: "✈️",
    wallet_id: "w-linked",
    deadline: "2026-12-31",
  },
  {
    id: "g-darurat",
    name: "Dana Darurat",
    target_amount: 50000000,
    current_amount: 15000000,
    icon: "🛡️",
    wallet_id: "w-linked",
    deadline: "2027-12-31",
  },
  {
    id: "g-orphan",
    name: "Goal Tanpa Dompet",
    target_amount: 5000000,
    current_amount: 1000000,
    icon: "🎯",
    wallet_id: null,
    deadline: "2026-08-31",
  },
];

const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-test-1",
    description: "Belanja Supermarket",
    amount: 350000,
    category: "Belanja",
    type: "EXPENSE",
    wallet_id: "w-linked",
    wallet_name: "Dompet Bank BCA",
    date: "2026-11-14",
    goal_id: "g-liburan",
    goal_name: "Liburan Jepang",
  },
  {
    id: "tx-test-2",
    description: "Gaji Bulanan",
    amount: 15000000,
    category: "Gaji",
    type: "INCOME",
    wallet_id: "w-linked",
    wallet_name: "Dompet Bank BCA",
    date: "2026-11-13",
  },
  {
    id: "tx-test-3",
    description: "Beli Kopi Pinggir Jalan",
    amount: 18000,
    category: "Kuliner",
    type: "EXPENSE",
    wallet_id: "w-unlinked",
    wallet_name: "Dompet Tunai Fisik",
    date: "2026-11-12",
  },
];

function createMockAuth(): AuthContextType {
  return {
    user: {
      id: "challenger-m3-user",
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
  };
}

function renderComponent(ui: React.ReactNode, route = "/transactions") {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={createMockAuth()}>
        <I18nProvider>
          <MemoryRouter initialEntries={[route]}>
            {ui}
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Empirical Challenger M3: Adversarial Validation of TransactionsPage (R4, R5)", () => {
  beforeEach(() => {
    spyOn(txQueries, "useTransactions").mockReturnValue({
      data: MOCK_TRANSACTIONS,
      isLoading: false,
    } as any);

    spyOn(walletQueries, "useWallets").mockReturnValue({
      data: MOCK_WALLETS,
      isLoading: false,
    } as any);

    spyOn(goalsApi, "fetchGoals").mockResolvedValue(MOCK_GOALS);
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
  });

  afterEach(() => {
    cleanup();
  });

  describe("Challenge 1: Transaction List Presentation & DOM Structure (R4)", () => {
    it("EMP-R4-04: DashboardPage recent transactions list also complies with divide-y and zero row border-b", () => {
      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: MOCK_TRANSACTIONS,
        isLoading: false,
      } as any);

      // Fixed November dates: "all time" keeps them in range whatever today is.
      const { container } = renderComponent(<DashboardPage />, "/?range=all");

      const recentContent = container.querySelector(".divide-y");
      expect(recentContent).toBeDefined();
      expect(recentContent!.className).toContain("divide-border");

      // Verify children inside recent transactions have no border-b
      const rows = recentContent!.querySelectorAll(".flex.items-center.justify-between");
      expect(rows.length).toBe(3);
      rows.forEach((row) => {
        expect(row.className).not.toMatch(/\bborder-b\b/);
        expect(row.className).not.toMatch(/\blast:border-0\b/);
      });
    });
  });
});
