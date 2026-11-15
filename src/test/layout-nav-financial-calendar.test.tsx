import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppRoutes } from "@/App";
import { AppLayout } from "@/components/layout/AppLayout";
import type { Transaction } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";
import * as transactionsApi from "@/features/transactions/query/transactions";

// Fixture transactions for calendar testing
const FIXTURE_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-1",
    type: "EXPENSE",
    amount: 65000,
    category: "Kuliner",
    description: "Makan Siang Soto Ayam",
    date: "2026-11-08",
    wallet_id: "w-primary",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-2",
    type: "EXPENSE",
    amount: 150000,
    category: "Belanja",
    description: "Belanja Supermarket",
    date: "2026-11-08",
    wallet_id: "w-primary",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-3",
    type: "INCOME",
    amount: 5000000,
    category: "Gaji",
    description: "Gaji Bulanan",
    date: "2026-11-08",
    wallet_id: "w-primary",
    wallet_name: "BCA Utama",
  },
  {
    id: "tx-4",
    type: "EXPENSE",
    amount: 1500000,
    category: "Transportasi",
    description: "Tiket Pesawat Pulang",
    date: "2026-11-15",
    wallet_id: "w-secondary",
    wallet_name: "GoPay",
  },
  {
    id: "tx-5",
    type: "TRANSFER",
    amount: 250000,
    category: "Transfer",
    description: "Pindah Dana ke GoPay",
    date: "2026-11-20",
    wallet_id: "w-primary",
    wallet_name: "BCA Utama",
  },
];

const mockUser: User = {
  id: "test-cal-user-123",
  app_metadata: {},
  user_metadata: { name: "Calendar Tester" },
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

describe("Suite 5: Route & Navigation Integration (R4 & 5-Tab Invariant)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders CalendarPage on /calendar route for authenticated users", () => {
    const queryClient = createTestQueryClient();
    const txApiSpy = spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(FIXTURE_TRANSACTIONS);
    const txHookSpy = spyOn(txQueries, "useTransactions").mockReturnValue({
      data: FIXTURE_TRANSACTIONS,
      isLoading: false,
    } as any);

    try {
      render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createMockAuthContext({ user: mockUser })}>
            <MemoryRouter initialEntries={["/calendar"]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      // CalendarPage renders header
      expect(screen.getByRole("heading", { name: "Kalender Keuangan" })).toBeDefined();
      expect(screen.getByText(/Visualisasi pengeluaran harian dan rincian transaksi per tanggal/i)).toBeDefined();
    } finally {
      txApiSpy.mockRestore();
      txHookSpy.mockRestore();
    }
  });

  it("blocks unauthenticated users from /calendar and redirects to /login", () => {
    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createMockAuthContext({ user: null })}>
          <MemoryRouter initialEntries={["/calendar"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    // Should redirect to /login and render login UI
    expect(screen.getByText(/Masuk ke Akun/i)).toBeDefined();
    expect(screen.getByPlaceholderText("••••••••")).toBeDefined();
  });

  it("renders 'Kalender' in AppLayout navigation items", () => {
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createMockAuthContext({ user: mockUser })}>
          <MemoryRouter initialEntries={["/"]}>
            <AppLayout>
              <div>Test Content</div>
            </AppLayout>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    // Desktop nav or mobile menu contains Kalender link
    const calendarLinks = container.querySelectorAll('a[href="/calendar"]');
    expect(calendarLinks.length).toBeGreaterThan(0);
    const linkTexts = Array.from(calendarLinks).map((l) => l.textContent?.trim());
    expect(linkTexts.some((t) => t?.includes("Kalender"))).toBe(true);
  });

  it("strictly preserves 4 items in the mobile bottom navigation bar (excluding calendar and investments)", () => {
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createMockAuthContext({ user: mockUser })}>
          <MemoryRouter initialEntries={["/"]}>
            <AppLayout>
              <div>Test Content</div>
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
  });
});

describe("Suite 12: Invariants & Token Compliance", () => {
  beforeEach(() => {
    cleanup();
  });

  it("strictly preserves mobile bottom navigation bar items in AppLayout (excluding investments)", () => {
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createMockAuthContext({ user: mockUser })}>
          <MemoryRouter initialEntries={["/"]}>
            <AppLayout>
              <div>Test Content</div>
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
  });
});
