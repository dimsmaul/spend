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

const MOCK_WALLETS = [
  { id: "w-bca", name: "BCA Utama", type: "BANK" as const, balance: 15000000, currency: "IDR" },
  { id: "w-gopay", name: "GoPay", type: "E_WALLET" as const, balance: 750000, currency: "IDR" },
];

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

  describe("Area 1: Interaction & Modal Behavior", () => {
    it("empirically verifies view mode switcher on TransactionsPage switches between list and calendar", () => {
      const queryClient = createTestQueryClient();
      spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(ADVERSARIAL_TRANSACTIONS);
      spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: ADVERSARIAL_TRANSACTIONS,
        isLoading: false,
      } as any);
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: MOCK_WALLETS,
        isLoading: false,
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/transactions"]}>
            <TransactionsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Default state: Daftar button is secondary (active)
      const listBtn = screen.getByRole("button", { name: "Tampilan Daftar" });
      const calBtn = screen.getByRole("button", { name: "Tampilan Kalender" });
      expect(listBtn).toBeDefined();
      expect(calBtn).toBeDefined();

      // List shows transaction items
      expect(screen.getByText("Sate Ayam Madura")).toBeDefined();
      expect(screen.queryByRole("grid")).toBeNull();

      // Switch to Calendar
      fireEvent.click(calBtn);
      expect(screen.getByRole("grid")).toBeDefined();
      expect(screen.getByText("Tampilan Kalender Keuangan")).toBeDefined();

      // Switch back to List
      fireEvent.click(listBtn);
      expect(screen.getByText("Sate Ayam Madura")).toBeDefined();
      expect(screen.queryByRole("grid")).toBeNull();
    });

    it("empirically verifies TransactionsPage respects ?view=calendar in query string", () => {
      const queryClient = createTestQueryClient();
      spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(ADVERSARIAL_TRANSACTIONS);
      spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: ADVERSARIAL_TRANSACTIONS,
        isLoading: false,
      } as any);
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: MOCK_WALLETS,
        isLoading: false,
      } as any);

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/transactions?view=calendar"]}>
            <TransactionsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Should directly render calendar view
      expect(screen.getByRole("grid")).toBeDefined();
      expect(screen.getByText("Tampilan Kalender Keuangan")).toBeDefined();
    });
  });
});
