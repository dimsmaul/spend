import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppRoutes } from "@/App";
import type { Transaction } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";
import * as transactionsApi from "@/features/transactions/query/transactions";

function LocationDisplay() {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location-pathname">{location.pathname}</div>
      <div data-testid="location-state">{JSON.stringify(location.state)}</div>
    </div>
  );
}

const ADVERSARIAL_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-adv-1",
    type: "EXPENSE",
    amount: 75000,
    category: "Kuliner",
    description: "Sate Ayam Madura",
    date: "2026-11-08",
    wallet_id: "w-bca",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-adv-2",
    type: "EXPENSE",
    amount: 125000,
    category: "Transportasi",
    description: "Bensin Pertamax",
    date: "2026-11-08",
    wallet_id: "w-gopay",
    wallet_name: "GoPay",
  },
  {
    id: "tx-adv-3",
    type: "INCOME",
    amount: 7500000,
    category: "Gaji",
    description: "Salary November",
    date: "2026-11-08",
    wallet_id: "w-bca",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-adv-4",
    type: "TRANSFER",
    amount: 300000,
    category: "Transfer",
    description: "Transfer ke GoPay",
    date: "2026-11-08",
    wallet_id: "w-bca",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-adv-leap",
    type: "EXPENSE",
    amount: 500000,
    category: "Belanja",
    description: "Leap Day Special Purchase",
    date: "2024-02-29",
    wallet_id: "w-bca",
    wallet_name: "BCA Utama",
  },
];

const mockAuthUser: User = {
  id: "cal-tester-uuid",
  app_metadata: {},
  user_metadata: { name: "Calendar QA Tester" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "calendar.tester@budggt.internal",
};

const mockBootstrapUser: User = {
  id: "bootstrap-user-uuid",
  app_metadata: {},
  user_metadata: { name: "Bootstrap User", is_bootstrap: true },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "bootstrap@budggt.internal",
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

describe("Empirical Challenger Suite: Financial Calendar Invariants", () => {
  beforeEach(() => {
    cleanup();
  });

  describe("Area 2: Route & Auth Invariant", () => {
    it("empirically verifies /calendar renders CalendarPage when authenticated", () => {
      const queryClient = createTestQueryClient();
      spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(ADVERSARIAL_TRANSACTIONS);
      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: ADVERSARIAL_TRANSACTIONS,
        isLoading: false,
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockAuthUser })}>
            <MemoryRouter initialEntries={["/calendar"]}>
              <AppRoutes />
              <LocationDisplay />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      expect(screen.getByRole("heading", { name: "Kalender Keuangan" })).toBeDefined();
      expect(screen.getByRole("grid")).toBeDefined();
      expect(screen.getByTestId("location-pathname").textContent).toBe("/calendar");
    });

    it("empirically verifies /calendar redirects to /login when unauthenticated", () => {
      const queryClient = createTestQueryClient();

      render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: null })}>
            <MemoryRouter initialEntries={["/calendar"]}>
              <AppRoutes />
              <LocationDisplay />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      // Redirected to /login
      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      expect(screen.getByText(/Masuk ke Akun/i)).toBeDefined();

      // State preserved
      const state = JSON.parse(screen.getByTestId("location-state").textContent || "{}");
      expect(state.from.pathname).toBe("/calendar");
    });

    it("empirically verifies /calendar redirects to /setup when accessed by bootstrap user", () => {
      const queryClient = createTestQueryClient();

      render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockBootstrapUser })}>
            <MemoryRouter initialEntries={["/calendar"]}>
              <AppRoutes />
              <LocationDisplay />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      expect(screen.getByTestId("location-pathname").textContent).toBe("/setup");
    });
  });
});
