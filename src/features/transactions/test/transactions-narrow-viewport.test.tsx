import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { TransactionsPage } from "@/features/transactions";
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
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout>{children}</AppLayout>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("Transactions page: mobile viewport layout stress", () => {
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

    it("renders cleanly without horizontal break on ultra-narrow viewports (320px, 360px) with 100+ character descriptions", async () => {
      const useData = await import("@/features/transactions/query/queries");
      spyOn(useData, "useTransactions").mockReturnValue({
        data: extremeTransactions,
        isLoading: false,
      } as any);
      spyOn(await import("@/features/wallets/query/queries"), "useWallets").mockReturnValue({
        data: mockWalletsList,
        isLoading: false,
      } as any);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      const narrowWidths = [320, 360];

      for (const width of narrowWidths) {
        cleanup();
        const { container } = renderLayoutWithWidth(
          width,
          <QueryClientProvider client={queryClient}>
            <TransactionsPage />
          </QueryClientProvider>
        );

        // Verify layout elements are constrained
        const rootDiv = container.firstElementChild as HTMLElement;
        expect(rootDiv.className).toContain("flex-col");
        expect(rootDiv.className).toContain("min-h-screen");

        // Verify main container has mobile padding and boundary
        const main = container.querySelector("main");
        expect(main).not.toBeNull();
        expect(main?.className).toContain("container");
        expect(main?.className).toContain("mx-auto");
        expect(main?.className).toContain("px-4");

        // Verify all rendered transaction items have truncate and min-w-0
        const descElements = container.querySelectorAll("p.truncate");
        expect(descElements.length).toBeGreaterThanOrEqual(1);

        descElements.forEach((el) => {
          // Parent flex container must have min-w-0 to allow truncate to work properly in CSS flexbox
          const flexParent = el.parentElement;
          expect(flexParent?.className).toContain("min-w-0");
        });

        // Verify amount containers have shrink-0 so prices are never wrapped or cut off
        const amountElements = container.querySelectorAll(".shrink-0");
        expect(amountElements.length).toBeGreaterThan(0);
      }
    });
});
