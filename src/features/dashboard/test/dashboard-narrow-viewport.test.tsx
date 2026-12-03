import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import type { Transaction, Wallet } from "@/types";

const mockAuthenticatedUser: User = {
  id: "test-user-adversarial-001",
  app_metadata: {},
  user_metadata: { name: "Adversarial Tester" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "challenger@budggt.local",
};

function renderLayoutWithWidth(width: number, children: React.ReactNode) {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  });

  const authValue: AuthContextType = {
    user: mockAuthenticatedUser,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };

  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={["/?range=all"]}>
        <AppLayout>{children}</AppLayout>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("Dashboard page: mobile viewport layout stress", () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as any;
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.matchMedia = originalMatchMedia;
  });

    const extremeTransactions: Transaction[] = [
      {
        id: "tx-extreme-1",
        description:
          "PT SUPERMARKET MEGA JAYA MAKMUR ABADI SENTOSA INDONESIA CABANG PUSAT JAKARTA SELATAN KELAPA GADING BOULEVARD TIMUR RAYA BLOK M1 NO 999",
        amount: 999999999999,
        category: "Kuliner",
        type: "EXPENSE",
        wallet_id: "wallet-1",
        wallet_name: "BCA Platinum Rekening Giro Bisnis Korporasi Indonesia",
        date: "2026-11-09",
      },
      {
        id: "tx-extreme-2",
        description:
          "SupercalifragilisticexpialidociousHypermarketMegaIndonesianRetailCenterVeryLongWordWithoutSpacesOrHyphens1234567890",
        amount: 150000000,
        category: "Kebutuhan",
        type: "INCOME",
        wallet_id: "wallet-1",
        wallet_name: "Giro",
        date: "2026-11-09",
      },
    ];

    const mockWalletsList: Wallet[] = [
      {
        id: "wallet-1",
        name: "BCA Platinum Rekening Giro Bisnis Korporasi Indonesia",
        type: "BANK",
        balance: 1000000000,
        currency: "IDR",
      },
    ];

    it("verifies DashboardPage renders cleanly on 320px viewport with extreme descriptions and min-w-0 truncation", async () => {
      const useData = await import("@/features/transactions/query/queries");
      const { DashboardPage } = await import("@/features/dashboard");

      spyOn(useData, "useTransactions").mockReturnValue({
        data: extremeTransactions,
        isLoading: false,
      } as any);
      spyOn(await import("@/features/wallets/query/queries"), "useWallets").mockReturnValue({
        data: mockWalletsList,
        isLoading: false,
      } as any);
      const investmentsQueries = await import("@/features/investments/query/queries");
      spyOn(investmentsQueries, "useHoldings").mockReturnValue({ data: [], isLoading: false } as any);
      const debtsQueries = await import("@/features/debts/query/queries");
      spyOn(debtsQueries, "useDebts").mockReturnValue({ data: [], isLoading: false } as any);
      const budgetsQueries = await import("@/features/budgets/query/queries");
      spyOn(budgetsQueries, "useBudgets").mockReturnValue({ data: [], isLoading: false } as any);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      const { container } = renderLayoutWithWidth(
        320,
        <QueryClientProvider client={queryClient}>
          <DashboardPage />
        </QueryClientProvider>
      );

      // Verify recent transactions card has min-w-0 and truncate
      const descElements = container.querySelectorAll("p.truncate");
      expect(descElements.length).toBeGreaterThanOrEqual(1);

      descElements.forEach((el) => {
        const flexParent = el.parentElement;
        expect(flexParent?.className).toContain("min-w-0");
      });
    });
});
