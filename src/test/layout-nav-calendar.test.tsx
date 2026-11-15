import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppRoutes } from "@/App";
import { AppLayout } from "@/components/layout/AppLayout";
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

  describe("Area 3: Regression Invariants & Token Compliance", () => {
    it("empirically verifies mobile bottom navigation bar strictly retains 4 items (excluding /calendar and /investments)", () => {
      const queryClient = createTestQueryClient();

      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockAuthUser })}>
            <MemoryRouter initialEntries={["/"]}>
              <AppLayout>
                <div>Page Content</div>
              </AppLayout>
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      expect(bottomNav).not.toBeNull();
      const mobileTabs = bottomNav?.querySelectorAll("a");
      expect(mobileTabs).toBeDefined();
      expect(mobileTabs!.length).toBe(4);

      const tabLabels = Array.from(mobileTabs!).map((t) => t.textContent?.trim());
      expect(tabLabels).toEqual(["Dashboard", "Budget", "Transaksi", "Inbox"]);
      expect(tabLabels).not.toContain("Kalender");
      expect(tabLabels).not.toContain("Investasi");

      const tabHrefs = Array.from(mobileTabs!).map((t) => t.getAttribute("href"));
      expect(tabHrefs).toEqual(["/", "/budget", "/transactions", "/inbox"]);
      expect(tabHrefs).not.toContain("/calendar");
      expect(tabHrefs).not.toContain("/investments");
    });

    it("empirically verifies mobile menu dropdown contains exactly 12 items (excluding /calendar and /investments)", () => {
      const queryClient = createTestQueryClient();

      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockAuthUser })}>
            <MemoryRouter initialEntries={["/"]}>
              <AppLayout>
                <div>Page Content</div>
              </AppLayout>
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      // Click mobile hamburger menu
      const menuBtn = container.querySelector("header button.lg\\:hidden");
      expect(menuBtn).not.toBeNull();
      fireEvent.click(menuBtn!);

      const mobileDropdown = container.querySelector(".lg\\:hidden.border-b.bg-background");
      expect(mobileDropdown).not.toBeNull();
      const dropdownLinks = mobileDropdown?.querySelectorAll("a");
      expect(dropdownLinks).toBeDefined();
      expect(dropdownLinks!.length).toBe(12); // Expected 12 items in mobile menu

      const dropdownHrefs = Array.from(dropdownLinks!).map((l) => l.getAttribute("href"));
      expect(dropdownHrefs).not.toContain("/calendar");
      expect(dropdownHrefs).not.toContain("/investments");
    });

    it("empirically verifies desktop navbar includes Kalender link", () => {
      const queryClient = createTestQueryClient();

      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockAuthUser })}>
            <MemoryRouter initialEntries={["/"]}>
              <AppLayout>
                <div>Page Content</div>
              </AppLayout>
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      expect(desktopNav).not.toBeNull();
      const calLink = desktopNav?.querySelector('a[href="/calendar"]');
      expect(calLink).not.toBeNull();
      expect(calLink?.textContent?.trim()).toBe("Kalender");
    });
  });
});
