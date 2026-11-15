import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FinancialCalendar, DayBreakdownDialog } from "@/features/calendar";
import {
  getCalendarMonthGrid,
  getDayTransactionSummary,
  formatCompactIDR,
  INDONESIAN_MONTHS,
} from "@/features/calendar";
import type { Transaction } from "@/types";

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
    it("empirically verifies clicking date cell with transactions opens DayBreakdownDialog with exact date, expenses, income, and rows", async () => {
      let clickedDate = "";
      let clickedSummary: any = null;

      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
          onDateClick={(d, s) => {
            clickedDate = d;
            clickedSummary = s;
          }}
        />
      );

      // Date cell for 2026-11-08
      const cellNov8 = container.querySelector('[data-date="2026-11-08"]');
      expect(cellNov8).not.toBeNull();
      fireEvent.click(cellNov8!);

      // Verify callback arguments
      expect(clickedDate).toBe("2026-11-08");
      expect(clickedSummary).not.toBeNull();
      expect(clickedSummary.totalExpense).toBe(200000); // 75k + 125k
      expect(clickedSummary.totalIncome).toBe(7500000);
      expect(clickedSummary.transactions.length).toBe(4); // 2 expenses + 1 income + 1 transfer

      // Verify DayBreakdownDialog UI elements
      await waitFor(() => {
        expect(screen.getByText("Minggu, 8 November 2026")).toBeDefined();
      });

      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeDefined();

      // Total expense in dialog description
      expect(dialog.textContent).toContain("Pengeluaran: Rp 200.000");
      // Total income in dialog description
      expect(dialog.textContent).toContain("Pemasukan: Rp 7.500.000");

      // Individual transaction descriptions
      expect(screen.getByText("Sate Ayam Madura")).toBeDefined();
      expect(screen.getByText("Bensin Pertamax")).toBeDefined();
      expect(screen.getByText("Salary November")).toBeDefined();
      expect(screen.getByText("Transfer ke GoPay")).toBeDefined();

      // Signed amounts and badges
      expect(screen.getByText("-Rp 75.000")).toBeDefined();
      expect(screen.getByText("-Rp 125.000")).toBeDefined();
      expect(screen.getByText("+Rp 7.500.000")).toBeDefined();
      expect(screen.getByText("-Rp 300.000")).toBeDefined();
    });

    it("empirically verifies clicking date cell with 0 transactions displays friendly empty state and Rp 0 expense", async () => {
      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Nov 5, 2026 has zero transactions
      const cellNov5 = container.querySelector('[data-date="2026-11-05"]');
      expect(cellNov5).not.toBeNull();
      fireEvent.click(cellNov5!);

      await waitFor(() => {
        expect(screen.getByText("Kamis, 5 November 2026")).toBeDefined();
      });

      // Friendly empty state messages
      expect(screen.getByText("Belum ada transaksi pada tanggal ini")).toBeDefined();
      expect(
        screen.getByText("Tidak ada pengeluaran atau pemasukan yang tercatat.")
      ).toBeDefined();

      // Header shows 0 expense and does not render income span
      expect(screen.getByText("Rp 0")).toBeDefined();
      expect(screen.queryByText(/Pemasukan:/i)).toBeNull();
    });

    it("empirically verifies leap day 2024-02-29 cell click and breakdown", async () => {
      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2024}
          initialMonth={2}
        />
      );

      // Verify header is Februari 2024
      expect(screen.getByText("Februari 2024")).toBeDefined();

      // Cell 29 must exist
      const leapCell = container.querySelector('[data-date="2024-02-29"]');
      expect(leapCell).not.toBeNull();
      expect(leapCell?.textContent).toContain("29");
      expect(leapCell?.textContent).toContain("500rb");

      fireEvent.click(leapCell!);

      await waitFor(() => {
        expect(screen.getByText("Kamis, 29 Februari 2024")).toBeDefined();
      });

      expect(screen.getByText("Leap Day Special Purchase")).toBeDefined();
      expect(screen.getByText("-Rp 500.000")).toBeDefined();
    });

    it("empirically verifies 'Hari Ini' reset button restores current month and year", () => {
      render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2030}
          initialMonth={8}
        />
      );

      expect(screen.getByText("Agustus 2030")).toBeDefined();

      const todayBtn = screen.getByLabelText("Hari Ini");
      fireEvent.click(todayBtn);

      const now = new Date();
      const currentMonthName = INDONESIAN_MONTHS[now.getMonth()];
      const expectedTitle = `${currentMonthName} ${now.getFullYear()}`;

      expect(screen.getByText(expectedTitle)).toBeDefined();
    });
  });

  describe("Area 3: Regression Invariants & Token Compliance", () => {
    it("empirically verifies CardContent token compliance (contains px-(--card-spacing), rejects p-4/py-4)", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      const cardContent = container.querySelector('[data-slot="card-content"]');
      expect(cardContent).not.toBeNull();
      const classNames = cardContent?.className.split(/\s+/) || [];

      expect(classNames).toContain("px-(--card-spacing)");
      expect(classNames).not.toContain("p-4");
      expect(classNames).not.toContain("py-4");
      expect(classNames).not.toContain("pt-4");
      expect(classNames).not.toContain("pb-4");

      const card = container.querySelector('[data-slot="card"]');
      expect(card).not.toBeNull();
      expect(card?.className).toContain("py-(--card-spacing)");
    });

    it("empirically verifies responsive calendar cell heights and badges", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      const cell = container.querySelector('[data-date="2026-11-08"]');
      expect(cell).not.toBeNull();
      expect(cell?.className).toContain("min-h-[58px]");
      expect(cell?.className).toContain("sm:min-h-[88px]");
      expect(cell?.className).toContain("md:min-h-[96px]");

      const badge = cell?.querySelector('[data-slot="spending-badge"]');
      expect(badge).not.toBeNull();
      expect(badge?.textContent).toContain("200rb");
    });
  });

  describe("Area 4: Adversarial Edge Cases & Accessibility Invariants", () => {
    it("handles extreme amounts and boundary numbers in formatCompactIDR", () => {
      expect(formatCompactIDR(0)).toBe("0");
      expect(formatCompactIDR(-1000)).toBe("0");
      expect(formatCompactIDR(999)).toBe("999");
      expect(formatCompactIDR(1000)).toBe("1rb");
      expect(formatCompactIDR(999999)).toBe("1000rb");
      expect(formatCompactIDR(1000000)).toBe("1jt");
      expect(formatCompactIDR(1500000)).toBe("1.5jt");
      expect(formatCompactIDR(1000000000)).toBe("1M");
      expect(formatCompactIDR(2500000000)).toBe("2.5M");
      expect(formatCompactIDR(1234567890123)).toBe("1234.6M");
    });

    it("handles fallback to category when description is empty or undefined", () => {
      const txWithoutDesc: Transaction = {
        id: "tx-nodesc",
        type: "EXPENSE",
        amount: 25000,
        category: "Hiburan",
        description: "",
        date: "2026-11-08",
        wallet_id: "w-bca",
      };

      const summary = getDayTransactionSummary("2026-11-08", [txWithoutDesc]);
      render(
        <DayBreakdownDialog
          open={true}
          onOpenChange={() => {}}
          dateString="2026-11-08"
          summary={summary}
        />
      );

      // Falls back to category "Hiburan" as title
      const titleElements = screen.getAllByText("Hiburan");
      expect(titleElements.length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("-Rp 25.000")).toBeDefined();
    });

    it("verifies ARIA accessibility tree invariants for financial calendar", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={ADVERSARIAL_TRANSACTIONS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Grid container has role="grid" and descriptive label
      const grid = container.querySelector('[role="grid"]');
      expect(grid).not.toBeNull();
      expect(grid?.getAttribute("aria-label")).toBe("Kalender November 2026");

      // Column headers
      const columnHeaders = container.querySelectorAll('[role="columnheader"]');
      expect(columnHeaders.length).toBe(7);

      // Grid cells
      const cells = container.querySelectorAll('[role="gridcell"]');
      expect([35, 42]).toContain(cells.length);

      // Selected cell aria-selected
      const cellNov8 = container.querySelector('[data-date="2026-11-08"]');
      expect(cellNov8).not.toBeNull();
      fireEvent.click(cellNov8!);
      expect(cellNov8?.getAttribute("aria-selected")).toBe("true");

      // Cell aria-label includes spending details
      expect(cellNov8?.getAttribute("aria-label")).toContain("total pengeluaran Rp 200.000");
    });

    it("verifies grid generates valid date structures across leap and boundary months", () => {
      // 5-row month: November 2026 starts on Sunday (0 leading days), 30 days -> 35 cells
      const gridNov2026 = getCalendarMonthGrid(2026, 11);
      expect(gridNov2026.length).toBe(35);
      expect(gridNov2026.filter((c) => c.isCurrentMonth).length).toBe(30);

      // 6-row month: August 2026 starts on Saturday (6 leading days), 31 days -> 42 cells
      const gridAug2026 = getCalendarMonthGrid(2026, 8);
      expect(gridAug2026.length).toBe(42);
      expect(gridAug2026.filter((c) => c.isCurrentMonth).length).toBe(31);

      // February 2025: 28 days non-leap
      const gridFeb2025 = getCalendarMonthGrid(2025, 2);
      expect(gridFeb2025.filter((c) => c.isCurrentMonth).length).toBe(28);

      // February 2024: 29 days leap
      const gridFeb2024 = getCalendarMonthGrid(2024, 2);
      expect(gridFeb2024.filter((c) => c.isCurrentMonth).length).toBe(29);
    });
  });
});
