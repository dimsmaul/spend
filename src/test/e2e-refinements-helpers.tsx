// @ts-nocheck
import React from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";

import { AuthContext, type AuthContextType } from "@/test/authContext";
import type { RecurringRule } from "@/features/recurring";
import type { Transaction, Wallet, Goal } from "@/types";
import type { InboxItem } from "@/features/inbox";
import type { Budget } from "@/features/budgets";

// ============================================================================
// Safe Dynamic Loaders for Milestone Implementations in Progress
// ============================================================================
export async function loadI18nModule() {
  try {
    // @ts-ignore
    return await import("@/i18n");
  } catch {
    try {
      // @ts-ignore
      return await import("@/i18n/I18nContext");
    } catch {
      return null;
    }
  }
}

export async function loadBudgetDetailPage() {
  try {
    // @ts-ignore
    return await import("@/features/budgets");
  } catch {
    return null;
  }
}

export async function loadWalletDetailPage() {
  try {
    // @ts-ignore
    return await import("@/features/wallets");
  } catch {
    return null;
  }
}

// ============================================================================
// Test Fixtures
// ============================================================================
export const FIXTURE_WALLETS: Wallet[] = [
  {
    id: "w-bca",
    name: "BCA Tabungan",
    type: "BANK",
    balance: 15000000,
    currency: "IDR",
    icon: "Landmark",
    goal_ids: ["g-emergency"],
  },
  {
    id: "w-cash",
    name: "Dompet Tunai",
    type: "CASH",
    balance: 500000,
    currency: "IDR",
    icon: "Banknote",
    goal_ids: [],
  },
  {
    id: "w-mandiri",
    name: "Mandiri Payroll",
    type: "BANK",
    balance: 8500000,
    currency: "IDR",
    icon: "Landmark",
    goal_ids: ["g-emergency", "g-holiday"],
  },
];

export const FIXTURE_GOALS: Goal[] = [
  {
    id: "g-emergency",
    name: "Dana Darurat 6 Bulan",
    target_amount: 30000000,
    current_amount: 15000000,
    deadline: "2027-12-31",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    icon: "🛡️",
  },
  {
    id: "g-holiday",
    name: "Liburan Jepang",
    target_amount: 25000000,
    current_amount: 5000000,
    deadline: "2026-11-30",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
    icon: "✈️",
  },
];

export const FIXTURE_BUDGETS: Budget[] = [
  {
    id: "b-food",
    category: "Kuliner",
    target_amount: 3000000,
    spent_amount: 1800000,
    period: "2026-11",
    color: "bg-orange-500",
  },
  {
    id: "b-transport",
    category: "Transport",
    target_amount: 1500000,
    spent_amount: 900000,
    period: "2026-11",
    color: "bg-blue-500",
  },
  {
    id: "b-bills",
    category: "Tagihan",
    target_amount: 1000000,
    spent_amount: 1200000, // overspent
    period: "2026-11",
    color: "bg-red-500",
  },
];

export const FIXTURE_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-1",
    type: "EXPENSE",
    amount: 50000,
    category: "Kuliner",
    description: "Kopi Kenangan Senopati",
    date: "2026-11-10",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    goal_id: null,
  },
  {
    id: "tx-2",
    type: "EXPENSE",
    amount: 500000,
    category: "Tabungan",
    description: "Setor Alokasi Dana Darurat",
    date: "2026-11-09",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    goal_id: "g-emergency",
    goal_name: "Dana Darurat 6 Bulan",
  },
  {
    id: "tx-3",
    type: "INCOME",
    amount: 12000000,
    category: "Gaji",
    description: "Gaji Bulanan PT Maju",
    date: "2026-11-01",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
  },
];

export const FIXTURE_INBOX_ITEMS: InboxItem[] = [
  {
    id: "inbox-1",
    source: "RECEIPT",
    description: "Starbucks Reserve Roastery",
    amount: 85000,
    date: "2026-11-12",
    category: "Kuliner",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    status: "PENDING",
  },
  {
    id: "inbox-2",
    source: "BANK_CSV",
    description: "SPBU Pertamina Shell Daan Mogot",
    amount: 300000,
    date: "2026-11-11",
    category: "Transport",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
    status: "PENDING",
  },
];

export const FIXTURE_RECURRING: RecurringRule[] = [
  {
    id: "rec-1",
    name: "Langganan Spotify Family",
    type: "EXPENSE",
    amount: 86900,
    category: "Hiburan",
    wallet_id: "w-bca",
    wallet_name: "BCA Tabungan",
    interval: "MONTHLY",
    next_due_date: "2026-11-25",
    is_paused: false,
  },
  {
    id: "rec-2",
    name: "Membership Celebrity Fitness",
    type: "EXPENSE",
    amount: 550000,
    category: "Kesehatan",
    wallet_id: "w-mandiri",
    wallet_name: "Mandiri Payroll",
    interval: "MONTHLY",
    next_due_date: "2026-12-01",
    is_paused: true,
  },
];

// Helper to construct Mock Auth Context
export const mockUser: User = {
  id: "user-owner-1",
  app_metadata: {},
  user_metadata: { name: "Budi Santoso" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "budi.santoso@example.com",
};

export function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: mockUser,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

export function renderWithAuth(
  ui: React.ReactNode,
  authValues: Partial<AuthContextType> = {},
  initialEntries: string[] = ["/"]
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  const authContextValue = createMockAuthContext(authValues);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authContextValue}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
