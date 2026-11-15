import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "@/features/transactions";
import type { Transaction } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";
import * as transactionsApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";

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

const MOCK_WALLETS = [
  { id: "w-primary", name: "BCA Utama", type: "BANK" as const, balance: 10000000, currency: "IDR" },
  { id: "w-secondary", name: "GoPay", type: "E_WALLET" as const, balance: 500000, currency: "IDR" },
];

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

  it("renders View Mode toggle on TransactionsPage and switches between List and Calendar", () => {
    const queryClient = createTestQueryClient();
    const txApiSpy = spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(FIXTURE_TRANSACTIONS);
    const walApiSpy = spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
    const txHookSpy = spyOn(txQueries, "useTransactions").mockReturnValue({
      data: FIXTURE_TRANSACTIONS,
      isLoading: false,
    } as any);
    const walHookSpy = spyOn(walletQueries, "useWallets").mockReturnValue({
      data: MOCK_WALLETS,
      isLoading: false,
    } as any);

    try {
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/transactions"]}>
            <TransactionsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Initial state: Daftar button is active, list is visible
      const daftarBtn = screen.getByRole("button", { name: "Tampilan Daftar" });
      const kalenderBtn = screen.getByRole("button", { name: "Tampilan Kalender" });
      expect(daftarBtn).toBeDefined();
      expect(kalenderBtn).toBeDefined();

      // Default list shows transaction items
      expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();

      // Click 'Kalender' view toggle
      fireEvent.click(kalenderBtn);

      // Should switch to calendar view
      expect(screen.getByRole("grid")).toBeDefined();
      expect(screen.getByText("Tampilan Kalender Keuangan")).toBeDefined();

      // Click 'Daftar' view toggle
      fireEvent.click(daftarBtn);

      // Should switch back to list view
      expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();
    } finally {
      txApiSpy.mockRestore();
      walApiSpy.mockRestore();
      txHookSpy.mockRestore();
      walHookSpy.mockRestore();
    }
  });
});
