import React, { useState } from "react";
import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import {
  getCalendarMonthGrid,
  calculateDailySpending,
  groupTransactionsByDate,
  getDayTransactionSummary,
  formatCompactIDR,
  formatFullIDR,
  WEEKDAY_HEADERS,
  INDONESIAN_MONTHS,
  type CalendarCell,
} from "../hooks/calendar-utils";
import { CalendarDateCell } from "../components/calendar-date-cell";
import { FinancialCalendar } from "../components/financial-calendar";
import { CalendarHeader } from "../components/calendar-header";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import type { Transaction } from "@/types";

describe("Challenger Cal R3: Empirical Stress & Property-Based Calendar Tests", () => {
  beforeEach(() => {
    cleanup();
  });

  describe("1. Sunday-First Math Invariants & Boundary Proofs (1970–2099)", () => {
    it("satisfies Sunday-first invariant: cell 0 is Sunday (getDay() === 0) and cell 6 is Saturday (getDay() === 6) across 1,560 months", () => {
      // 130 years * 12 months = 1,560 months
      let totalMonthsChecked = 0;

      for (let year = 1970; year <= 2099; year++) {
        for (let month = 1; month <= 12; month++) {
          const cells = getCalendarMonthGrid(year, month);
          totalMonthsChecked++;

          // Property 1: Grid size must be either 35 or 42 cells (multiple of 7)
          expect(cells.length === 35 || cells.length === 42).toBe(true);
          expect(cells.length % 7).toBe(0);

          // Property 2: In Sunday-first math, every cell index i must align with i % 7 weekday
          // 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday
          expect(cells[0].date.getDay()).toBe(0); // First cell is always Sunday
          expect(cells[6].date.getDay()).toBe(6); // 7th cell is always Saturday
          expect(cells[cells.length - 1].date.getDay()).toBe(6); // Last cell is always Saturday

          for (let i = 0; i < cells.length; i++) {
            const expectedDay = i % 7;
            expect(cells[i].date.getDay()).toBe(expectedDay);
            expect(cells[i].dayNumber).toBe(cells[i].date.getDate());

            // Check dateString consistency YYYY-MM-DD
            const expectedDateString = `${cells[i].date.getFullYear()}-${String(
              cells[i].date.getMonth() + 1
            ).padStart(2, "0")}-${String(cells[i].date.getDate()).padStart(2, "0")}`;
            expect(cells[i].dateString).toBe(expectedDateString);

            // Property 3: Consecutive cell dates must be consecutive calendar days
            if (i > 0) {
              const prev = cells[i - 1].date;
              const curr = cells[i].date;
              const expectedNextDate = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
              expect(curr.getFullYear()).toBe(expectedNextDate.getFullYear());
              expect(curr.getMonth()).toBe(expectedNextDate.getMonth());
              expect(curr.getDate()).toBe(expectedNextDate.getDate());
            }
          }

          // Property 4: Current month cell count must strictly match calendar rules
          const currentMonthCells = cells.filter((c) => c.isCurrentMonth);
          const expectedDaysInMonth = new Date(year, month, 0).getDate();
          expect(currentMonthCells.length).toBe(expectedDaysInMonth);

          // All current month cells must have matching year & month
          currentMonthCells.forEach((c, idx) => {
            expect(c.date.getFullYear()).toBe(year);
            expect(c.date.getMonth() + 1).toBe(month);
            expect(c.dayNumber).toBe(idx + 1);
          });
        }
      }

      expect(totalMonthsChecked).toBe(130 * 12);
    });

    it("evaluates leap year leap day correctness empirically (Feb 2024=29, Feb 2025=28, 2000=29, 2100=28)", () => {
      // Century leap year divisible by 400 (2000 is leap)
      const feb2000 = getCalendarMonthGrid(2000, 2).filter((c) => c.isCurrentMonth);
      expect(feb2000.length).toBe(29);
      expect(feb2000[28].dateString).toBe("2000-02-29");

      // Century non-leap year divisible by 100 but not 400 (2100 is NOT leap)
      const feb2100 = getCalendarMonthGrid(2100, 2).filter((c) => c.isCurrentMonth);
      expect(feb2100.length).toBe(28);
      expect(feb2100[27].dateString).toBe("2100-02-28");

      // Standard leap year (2024 is leap)
      const feb2024 = getCalendarMonthGrid(2024, 2).filter((c) => c.isCurrentMonth);
      expect(feb2024.length).toBe(29);
      expect(feb2024[28].dateString).toBe("2024-02-29");

      // Standard common year (2025 is not leap)
      const feb2025 = getCalendarMonthGrid(2025, 2).filter((c) => c.isCurrentMonth);
      expect(feb2025.length).toBe(28);
      expect(feb2025[27].dateString).toBe("2025-02-28");

      // Verify all leap years between 1970 and 2099
      for (let yr = 1970; yr <= 2099; yr++) {
        const isLeap = (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
        const febCells = getCalendarMonthGrid(yr, 2).filter((c) => c.isCurrentMonth);
        expect(febCells.length).toBe(isLeap ? 29 : 28);
      }
    });

    it("verifies November 2026: Nov 1 is Sunday -> index 0 with 0 leading days, exactly 35 cells", () => {
      const grid = getCalendarMonthGrid(2026, 11);

      // November 2026 has 30 days and starts on Sunday
      expect(grid.length).toBe(35); // 5 weeks x 7 columns
      expect(grid[0].dayNumber).toBe(1);
      expect(grid[0].isCurrentMonth).toBe(true);
      expect(grid[0].dateString).toBe("2026-11-01");
      expect(grid[0].date.getDay()).toBe(0); // Sunday

      // Cell 29 is Nov 30, 2026 (Monday)
      expect(grid[29].dayNumber).toBe(30);
      expect(grid[29].isCurrentMonth).toBe(true);
      expect(grid[29].dateString).toBe("2026-11-30");
      expect(grid[29].date.getDay()).toBe(1); // Monday

      // Cells 30 to 34 are 5 trailing days from December (Dec 1 to Dec 5, 2026)
      expect(grid[30].dayNumber).toBe(1);
      expect(grid[30].isCurrentMonth).toBe(false);
      expect(grid[30].dateString).toBe("2026-12-01");

      expect(grid[34].dayNumber).toBe(5);
      expect(grid[34].isCurrentMonth).toBe(false);
      expect(grid[34].dateString).toBe("2026-12-05");
      expect(grid[34].date.getDay()).toBe(6); // Saturday
    });
  });

  describe("2. Grid Geometry: 35-Cell vs 42-Cell Allocation", () => {
    it("correctly identifies and generates 35-cell vs 42-cell calendar layouts", () => {
      // 35-cell month examples:
      // Feb 2026: starts Sunday (0 leading) + 28 days = 28 <= 35 -> 35 cells
      const feb2026 = getCalendarMonthGrid(2026, 2);
      expect(feb2026.length).toBe(35);

      // Jan 2026: starts Thursday (4 leading) + 31 days = 35 <= 35 -> exactly 35 cells
      const jan2026 = getCalendarMonthGrid(2026, 1);
      expect(jan2026.length).toBe(35);

      // Nov 2026: starts Sunday (0 leading) + 30 days = 30 <= 35 -> 35 cells
      const nov2026 = getCalendarMonthGrid(2026, 11);
      expect(nov2026.length).toBe(35);

      // 42-cell month examples:
      // May 2026: starts Friday (5 leading) + 31 days = 36 > 35 -> 42 cells
      const may2026 = getCalendarMonthGrid(2026, 5);
      expect(may2026.length).toBe(42);

      // Aug 2026: starts Saturday (6 leading) + 31 days = 37 > 35 -> 42 cells
      const aug2026 = getCalendarMonthGrid(2026, 8);
      expect(aug2026.length).toBe(42);

      // Oct 2022: starts Saturday (6 leading) + 31 days = 37 > 35 -> 42 cells
      const oct2022 = getCalendarMonthGrid(2022, 10);
      expect(oct2022.length).toBe(42);

      // May 2027: starts Saturday (6 leading) + 31 days = 37 > 35 -> 42 cells
      const may2027 = getCalendarMonthGrid(2027, 5);
      expect(may2027.length).toBe(42);
    });
  });

  describe("3. High Transaction Density & Overflow Pill Harness", () => {
    it("handles 50 transactions on a single day: renders 2 visible pills and '+48 lainnya' overflow badge", () => {
      const dateStr = "2026-11-12";
      const dummyTransactions: Transaction[] = Array.from({ length: 50 }, (_, i) => ({
        id: `dense-tx-${i}`,
        type: i % 5 === 0 ? "INCOME" : "EXPENSE",
        amount: (i + 1) * 100000,
        category: i % 2 === 0 ? "Kuliner" : "Belanja",
        description: `Transaksi Ke-${i + 1}`,
        date: dateStr,
        wallet_id: "w-dense",
        wallet_name: "BCA Primary",
      }));

      const cell: CalendarCell = {
        date: new Date(2026, 10, 12),
        dateString: dateStr,
        dayNumber: 12,
        isCurrentMonth: true,
        isToday: false,
      };

      let clickedDate = "";
      let pillClickedTx: Transaction | null = null;

      const { container } = render(
        <CalendarDateCell
          cell={cell}
          daySpending={25000000}
          transactions={dummyTransactions}
          isSelected={false}
          onClick={(d) => {
            clickedDate = d;
          }}
          onPillClick={(d, tx) => {
            clickedDate = d;
            pillClickedTx = tx;
          }}
          maxVisiblePills={2}
        />
      );

      // 1. Should display daily spending badge (25jt)
      const spendingBadge = container.querySelector('[data-slot="spending-badge"]');
      expect(spendingBadge).not.toBeNull();
      expect(spendingBadge?.textContent).toContain("25jt");

      // 2. Should render exactly 2 event pills
      const pills = container.querySelectorAll('[data-slot="event-pill"]');
      expect(pills.length).toBe(2);
      expect(pills[0].textContent).toContain("Transaksi Ke-1");
      expect(pills[1].textContent).toContain("Transaksi Ke-2");

      // 3. Should render overflow pill with '+48 lainnya' (50 - 2 = 48)
      const overflowBadge = container.querySelector('[data-slot="event-overflow"]');
      expect(overflowBadge).not.toBeNull();
      expect(overflowBadge?.textContent?.trim()).toBe("+48 lainnya");

      // 4. Clicking overflow pill invokes onClick with the date string
      fireEvent.click(overflowBadge!);
      expect(clickedDate).toBe(dateStr);

      // 5. Clicking first pill invokes onPillClick
      fireEvent.click(pills[0]);
      expect(pillClickedTx).not.toBeNull();
      expect((pillClickedTx as Transaction | null)?.id).toBe("dense-tx-0");
    });

    it("scales overflow badge count accurately for arbitrary transaction volumes (100 txs -> +98 lainnya, 3 txs -> +1 lainnya)", () => {
      const cell: CalendarCell = {
        date: new Date(2026, 10, 15),
        dateString: "2026-11-15",
        dayNumber: 15,
        isCurrentMonth: true,
        isToday: false,
      };

      // 100 transactions
      const txs100: Transaction[] = Array.from({ length: 100 }, (_, i) => ({
        id: `tx-100-${i}`,
        type: "EXPENSE",
        amount: 50000,
        category: "Transportasi",
        description: `Transportasi Ke-${i + 1}`,
        date: "2026-11-15",
        wallet_id: "w-1",
      }));

      const { container: c100, unmount: u100 } = render(
        <CalendarDateCell
          cell={cell}
          daySpending={5000000}
          transactions={txs100}
          isSelected={false}
          onClick={() => {}}
        />
      );

      expect(c100.querySelector('[data-slot="event-overflow"]')?.textContent?.trim()).toBe(
        "+98 lainnya"
      );
      u100();

      // Exactly 3 transactions with maxVisiblePills = 2 -> +1 lainnya
      const txs3: Transaction[] = Array.from({ length: 3 }, (_, i) => ({
        id: `tx-3-${i}`,
        type: "EXPENSE",
        amount: 25000,
        category: "Tagihan",
        description: `Tagihan Ke-${i + 1}`,
        date: "2026-11-15",
        wallet_id: "w-1",
      }));

      const { container: c3, unmount: u3 } = render(
        <CalendarDateCell
          cell={cell}
          daySpending={75000}
          transactions={txs3}
          isSelected={false}
          onClick={() => {}}
        />
      );

      expect(c3.querySelector('[data-slot="event-overflow"]')?.textContent?.trim()).toBe(
        "+1 lainnya"
      );
      u3();

      // Exactly 2 transactions -> NO overflow badge
      const txs2 = txs3.slice(0, 2);
      const { container: c2 } = render(
        <CalendarDateCell
          cell={cell}
          daySpending={50000}
          transactions={txs2}
          isSelected={false}
          onClick={() => {}}
        />
      );

      expect(c2.querySelector('[data-slot="event-overflow"]')).toBeNull();
    });

    it("verifies compact IDR currency formatting across wide financial bounds", () => {
      // 0 or negative
      expect(formatCompactIDR(0)).toBe("0");
      expect(formatCompactIDR(-1000)).toBe("0");

      // Sub-thousand
      expect(formatCompactIDR(250)).toBe("250");
      expect(formatCompactIDR(999)).toBe("999");

      // Thousands (rb)
      expect(formatCompactIDR(1000)).toBe("1rb");
      expect(formatCompactIDR(15000)).toBe("15rb");
      expect(formatCompactIDR(65000)).toBe("65rb");
      expect(formatCompactIDR(250000)).toBe("250rb");
      expect(formatCompactIDR(999000)).toBe("999rb");

      // Millions (jt)
      expect(formatCompactIDR(1000000)).toBe("1jt");
      expect(formatCompactIDR(1500000)).toBe("1.5jt");
      expect(formatCompactIDR(10000000)).toBe("10jt");
      expect(formatCompactIDR(125000000)).toBe("125jt");
      expect(formatCompactIDR(999000000)).toBe("999jt");

      // Billions (M)
      expect(formatCompactIDR(1000000000)).toBe("1M");
      expect(formatCompactIDR(2500000000)).toBe("2.5M");
      expect(formatCompactIDR(100000000000)).toBe("100M");
    });
  });

  describe("4. Border Classes & CSS Seamless Grid Styling", () => {
    it("applies border-r, border-b, and 7n / nth-last-child(-n+7) border suppression rules on CalendarDateCell", () => {
      const cell: CalendarCell = {
        date: new Date(2026, 10, 8),
        dateString: "2026-11-08",
        dayNumber: 8,
        isCurrentMonth: true,
        isToday: false,
      };

      const { container } = render(
        <CalendarDateCell
          cell={cell}
          daySpending={0}
          transactions={[]}
          isSelected={false}
          onClick={() => {}}
        />
      );

      const cellElement = container.querySelector('[role="gridcell"]');
      expect(cellElement).not.toBeNull();
      const className = cellElement?.className || "";

      // Right border & bottom border defaults
      expect(className).toContain("border-r");
      expect(className).toContain("border-b");

      // Seamless border suppression classes
      expect(className).toContain("[&:nth-child(7n)]:border-r-0");
      expect(className).toContain("[&:nth-last-child(-n+7)]:border-b-0");

      // Subtle focus ring styling
      expect(className).toContain("focus-visible:ring-1");
      expect(className).toContain("focus-visible:ring-ring/50");
      expect(className).toContain("focus-visible:ring-inset");
    });

    it("verifies today badge vs outside month styling invariants", () => {
      // 1. Today cell
      const todayCell: CalendarCell = {
        date: new Date(),
        dateString: "2026-11-11",
        dayNumber: 11,
        isCurrentMonth: true,
        isToday: true,
      };

      const { container: todayContainer, unmount: uToday } = render(
        <CalendarDateCell
          cell={todayCell}
          daySpending={0}
          transactions={[]}
          isSelected={false}
          onClick={() => {}}
        />
      );

      const todayBadge = todayContainer.querySelector(".bg-primary.text-primary-foreground.rounded-full");
      expect(todayBadge).not.toBeNull();
      expect(todayBadge?.textContent?.trim()).toBe("11");
      uToday();

      // 2. Outside month cell
      const outsideCell: CalendarCell = {
        date: new Date(2026, 9, 31),
        dateString: "2026-10-31",
        dayNumber: 31,
        isCurrentMonth: false,
        isToday: false,
      };

      const { container: outsideContainer } = render(
        <CalendarDateCell
          cell={outsideCell}
          daySpending={0}
          transactions={[]}
          isSelected={false}
          onClick={() => {}}
        />
      );

      const cellEl = outsideContainer.querySelector('[role="gridcell"]');
      expect(cellEl?.className).toContain("text-muted-foreground/40");
      expect(cellEl?.className).toContain("bg-muted/10");
    });
  });

  describe("5. FinancialCalendar Component Continuous Grid & Header Toolbar", () => {
    it("renders full-width grid container with 7 Indonesian weekday headers starting with 'Min'", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Two-column layout with sidebar container
      const sidebarContainer = container.querySelector(".lg\\:grid-cols-\\[280px_1fr\\]");
      expect(sidebarContainer).not.toBeNull();

      // Card must be w-full
      const card = container.querySelector('[data-slot="card"]');
      expect(card?.className).toContain("w-full");

      // Weekday headers must start with Min (Sunday)
      const columnHeaders = container.querySelectorAll('[role="columnheader"]');
      expect(columnHeaders.length).toBe(7);
      const headerTexts = Array.from(columnHeaders).map((h) => h.textContent?.trim());
      expect(headerTexts).toEqual(["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]);
    });

    it("renders simplified header toolbar without dropdowns or add transaction buttons", () => {
      const { container } = render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Must have "Hari Ini" button
      expect(screen.getByLabelText("Hari Ini")).toBeDefined();

      // Must have navigation chevrons
      expect(screen.getByLabelText("Bulan sebelumnya")).toBeDefined();
      expect(screen.getByLabelText("Bulan berikutnya")).toBeDefined();

      // Must have bold title "November 2026"
      expect(screen.getByText("November 2026")).toBeDefined();

      // Must NOT have month dropdown trigger
      const selectTriggers = container.querySelectorAll('[data-slot="select-trigger"]');
      expect(selectTriggers.length).toBe(0);

      // Must NOT have "Catat Transaksi" button in header
      expect(screen.queryByText(/Catat Transaksi/i)).toBeNull();
      expect(screen.queryByText(/Tambah/i)).toBeNull();
    });
  });

  describe("6. Global Dropdown Select Name Display Stress Harness", () => {
    it("correctly resolves human-readable item names across diverse value types", () => {
      const options = [
        { id: "e10b1b11-5f21-4899-b1d4-8390b1aa32ff", name: "Kas Tunai Dompet" },
        { id: "e20b2b22-6f32-4900-c2e5-9401c2bb43aa", name: "Bank Danamon" },
      ];

      const { container } = render(
        <Select value="e10b1b11-5f21-4899-b1d4-8390b1aa32ff">
          <SelectTrigger>
            <SelectValue placeholder="Pilih Akun" />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt.id} value={opt.id}>
                {opt.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );

      const trigger = container.querySelector('[data-slot="select-trigger"]');
      expect(trigger?.textContent).toContain("Kas Tunai Dompet");
      expect(trigger?.textContent).not.toContain("e10b1b11-5f21-4899-b1d4-8390b1aa32ff");
    });
  });
});
