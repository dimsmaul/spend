import { describe, it, expect, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { FinancialCalendar } from "../components/financial-calendar";
import { CalendarSidebar } from "../components/calendar-sidebar";
import {
  getCalendarMonthGrid,
  calculateMonthlySummary,
  formatCompactIDR,
  formatFullIDR,
  formatIndonesianDate,
  getCategoryColorTheme,
  getDistinctCategories,
  filterTransactionsByCategories,
  formatTransactionCompact,
  CATEGORY_COLOR_THEMES,
} from "../hooks/calendar-utils";
import type { Transaction } from "@/types";

function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "challenger-cal-user",
      app_metadata: {},
      user_metadata: { name: "Challenger Tester" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "challenger@budggt.local",
    },
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

describe("Empirical Challenger Suite M2: Financial Calendar UI/UX Adversarial Verification", () => {
  beforeEach(() => {
    cleanup();
  });

  // =========================================================================
  // Area 1: Category Filtering Property & Boundary Testing
  // =========================================================================
  describe("Area 1: Category Filtering Property & Boundary Testing", () => {
    const SAMPLE_TXS: Transaction[] = [
      { id: "tx-1", type: "EXPENSE", amount: 50000, category: "Kuliner", description: "Bakso", date: "2026-11-01", wallet_id: "w-1" },
      { id: "tx-2", type: "EXPENSE", amount: 150000, category: "Belanja", description: "Baju", date: "2026-11-01", wallet_id: "w-1" },
      { id: "tx-3", type: "EXPENSE", amount: 35000, category: "Transportasi", description: "Kereta", date: "2026-11-02", wallet_id: "w-1" },
      { id: "tx-4", type: "EXPENSE", amount: 200000, category: "Tagihan", description: "WiFi", date: "2026-11-03", wallet_id: "w-1" },
      { id: "tx-5", type: "INCOME", amount: 5000000, category: "Gaji", description: "Gaji Bulanan", date: "2026-11-05", wallet_id: "w-1" },
      { id: "tx-6", type: "EXPENSE", amount: 75000, category: "  Kuliner  ", description: "Kopi (whitespace cat)", date: "2026-11-06", wallet_id: "w-1" },
      { id: "tx-7", type: "EXPENSE", amount: 12000, category: "", description: "Empty cat fallback", date: "2026-11-07", wallet_id: "w-1" },
      { id: "tx-8", type: "EXPENSE", amount: 45000, category: "Custom / Weird & 123", description: "Special chars", date: "2026-11-08", wallet_id: "w-1" },
      { id: "tx-9", type: "EXPENSE", amount: 80000, category: "<script>alert(1)</script>", description: "XSS string", date: "2026-11-09", wallet_id: "w-1" },
    ];

    it("handles undefined and null selectedCategories by returning all transactions", () => {
      expect(filterTransactionsByCategories(SAMPLE_TXS, undefined)).toEqual(SAMPLE_TXS);
      expect(filterTransactionsByCategories(SAMPLE_TXS, null as any)).toEqual(SAMPLE_TXS);
    });

    it("returns empty array when selectedCategories is an empty Set or empty Array", () => {
      expect(filterTransactionsByCategories(SAMPLE_TXS, new Set())).toEqual([]);
      expect(filterTransactionsByCategories(SAMPLE_TXS, [])).toEqual([]);
    });

    it("correctly normalizes category whitespace and maps empty strings to 'Lainnya'", () => {
      // tx-6 category is "  Kuliner  " -> trimmed to "Kuliner"
      const kulinerTxs = filterTransactionsByCategories(SAMPLE_TXS, new Set(["Kuliner"]));
      expect(kulinerTxs.map((t) => t.id)).toEqual(["tx-1", "tx-6"]);

      // tx-7 category is "" -> normalized to "Lainnya"
      const lainnyaTxs = filterTransactionsByCategories(SAMPLE_TXS, new Set(["Lainnya"]));
      expect(lainnyaTxs.map((t) => t.id)).toEqual(["tx-7"]);
    });

    it("filters special character and XSS strings without mangling or leaking", () => {
      const specialTxs = filterTransactionsByCategories(SAMPLE_TXS, new Set(["Custom / Weird & 123"]));
      expect(specialTxs.length).toBe(1);
      expect(specialTxs[0].id).toBe("tx-8");

      const xssTxs = filterTransactionsByCategories(SAMPLE_TXS, new Set(["<script>alert(1)</script>"]));
      expect(xssTxs.length).toBe(1);
      expect(xssTxs[0].id).toBe("tx-9");
    });

    it("guarantees disjoint partition property: subset + complement == full set", () => {
      const distinct = getDistinctCategories(SAMPLE_TXS);
      const allCategories = distinct.map((c) => c.category);
      expect(allCategories.length).toBeGreaterThan(0);

      // Choose arbitrary subset: first 3 categories
      const subset = new Set(allCategories.slice(0, 3));
      const complement = new Set(allCategories.slice(3));

      const inSubset = filterTransactionsByCategories(SAMPLE_TXS, subset);
      const inComplement = filterTransactionsByCategories(SAMPLE_TXS, complement);

      expect(inSubset.length + inComplement.length).toBe(SAMPLE_TXS.length);

      // Verify no intersection
      const subsetIds = new Set(inSubset.map((t) => t.id));
      for (const tx of inComplement) {
        expect(subsetIds.has(tx.id)).toBe(false);
      }
    });

    it("handles getDistinctCategories with duplicate categories, null amounts, and empty list", () => {
      expect(getDistinctCategories([])).toEqual([]);

      const distinct = getDistinctCategories(SAMPLE_TXS);
      // Kuliner has tx-1 (50000) and tx-6 (75000) -> count 2, totalAmount 125000
      const kuliner = distinct.find((c) => c.category === "Kuliner");
      expect(kuliner).toBeDefined();
      expect(kuliner?.count).toBe(2);
      expect(kuliner?.totalAmount).toBe(125000);

      // Lainnya from empty cat tx-7 (12000)
      const lainnya = distinct.find((c) => c.category === "Lainnya");
      expect(lainnya).toBeDefined();
      expect(lainnya?.count).toBe(1);
      expect(lainnya?.totalAmount).toBe(12000);

      // Verify list is alphabetically sorted
      for (let i = 0; i < distinct.length - 1; i++) {
        expect(distinct[i].category.localeCompare(distinct[i + 1].category)).toBeLessThanOrEqual(0);
      }
    });
  });

  // =========================================================================
  // Area 2: 130-Year Date Math & Leap Year Grid Testing (1970 - 2099)
  // =========================================================================
  describe("Area 2: 130-Year Date Math & Leap Year Grid Testing (1970 - 2099)", () => {
    it("empirically verifies 1560 consecutive months from 1970 to 2099 adhere to grid invariants", () => {
      // 130 years * 12 months = 1560 months
      let totalMonthsChecked = 0;

      for (let year = 1970; year <= 2099; year++) {
        for (let month = 1; month <= 12; month++) {
          const cells = getCalendarMonthGrid(year, month);
          totalMonthsChecked++;

          // Invariant 1: Grid cell count is strictly 35 or 42
          expect(cells.length === 35 || cells.length === 42).toBe(true);

          // Invariant 2: Current month days count matches true days in month
          const expectedDaysInMonth = new Date(year, month, 0).getDate();
          const currentMonthCells = cells.filter((c) => c.isCurrentMonth);
          expect(currentMonthCells.length).toBe(expectedDaysInMonth);

          // Invariant 3: First day in grid must be Sunday (index 0)
          // JS Date.getDay(): 0=Sun, 1=Mon, ..., 6=Sat
          expect(cells[0].date.getDay()).toBe(0);

          // Invariant 4: Last day in grid must be Saturday (index 6)
          expect(cells[cells.length - 1].date.getDay()).toBe(6);

          // Invariant 5: Day numbers in current month are strictly 1..expectedDaysInMonth
          expect(currentMonthCells[0].dayNumber).toBe(1);
          expect(currentMonthCells[currentMonthCells.length - 1].dayNumber).toBe(expectedDaysInMonth);

          // Invariant 6: Date strings are YYYY-MM-DD and have no NaN
          for (const cell of cells) {
            expect(cell.dateString).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(isNaN(cell.date.getTime())).toBe(false);
          }
        }
      }

      expect(totalMonthsChecked).toBe(130 * 12);
    });

    it("strictly verifies leap year boundary rules: Feb 2024=29, Feb 2025=28, Feb 2000=29, Feb 2100=28", () => {
      // 2024 is a leap year (divisible by 4)
      const feb2024 = getCalendarMonthGrid(2024, 2).filter((c) => c.isCurrentMonth);
      expect(feb2024.length).toBe(29);
      expect(feb2024[28].dateString).toBe("2024-02-29");

      // 2025 is a common year
      const feb2025 = getCalendarMonthGrid(2025, 2).filter((c) => c.isCurrentMonth);
      expect(feb2025.length).toBe(28);
      expect(feb2025[27].dateString).toBe("2025-02-28");

      // 2000 is a leap year (century divisible by 400)
      const feb2000 = getCalendarMonthGrid(2000, 2).filter((c) => c.isCurrentMonth);
      expect(feb2000.length).toBe(29);
      expect(feb2000[28].dateString).toBe("2000-02-29");

      // 2100 is not a leap year (century not divisible by 400)
      const feb2100 = getCalendarMonthGrid(2100, 2).filter((c) => c.isCurrentMonth);
      expect(feb2100.length).toBe(28);
      expect(feb2100[27].dateString).toBe("2100-02-28");
    });

    it("verifies December <-> January year transitions have correct cross-year padding", () => {
      // January 2026: 2026-01-01 is a Thursday (4).
      // Leading days under Sunday-first: Sun (28), Mon (29), Tue (30), Wed (31) of December 2025
      const jan2026 = getCalendarMonthGrid(2026, 1);
      const leadingDec = jan2026.filter((c) => !c.isCurrentMonth && c.dateString.startsWith("2025-12"));
      expect(leadingDec.length).toBe(4);
      expect(leadingDec[0].dateString).toBe("2025-12-28");
      expect(leadingDec[3].dateString).toBe("2025-12-31");

      // December 2026: 2026-12-31 is a Thursday (4).
      // Trailing days under Sunday-first: Fri (1), Sat (2) of January 2027 (fills 35-cell grid)
      const dec2026 = getCalendarMonthGrid(2026, 12);
      const trailingJan = dec2026.filter((c) => !c.isCurrentMonth && c.dateString.startsWith("2027-01"));
      expect(trailingJan.length).toBe(2);
      expect(trailingJan[0].dateString).toBe("2027-01-01");
      expect(trailingJan[1].dateString).toBe("2027-01-02");
    });
  });

  // =========================================================================
  // Area 3: Currency Formatting Limits & Rounding Boundaries
  // =========================================================================
  describe("Area 3: Currency Formatting Limits & Rounding Boundaries", () => {
    it("formats zero and negative numbers safely in formatCompactIDR", () => {
      expect(formatCompactIDR(0)).toBe("0");
      expect(formatCompactIDR(-1)).toBe("0");
      expect(formatCompactIDR(-9999999)).toBe("0");
      expect(formatCompactIDR(NaN)).toBe("0");
      expect(formatCompactIDR(null as any)).toBe("0");
    });

    it("handles boundary transitions accurately in formatCompactIDR", () => {
      // Sub-1000
      expect(formatCompactIDR(1)).toBe("1");
      expect(formatCompactIDR(999)).toBe("999");

      // Thousands (rb)
      expect(formatCompactIDR(1000)).toBe("1rb");
      expect(formatCompactIDR(1400)).toBe("1rb");
      expect(formatCompactIDR(1600)).toBe("2rb");
      expect(formatCompactIDR(65000)).toBe("65rb");
      expect(formatCompactIDR(999499)).toBe("999rb");
      expect(formatCompactIDR(999500)).toBe("1000rb");

      // Millions (jt)
      expect(formatCompactIDR(1000000)).toBe("1jt");
      expect(formatCompactIDR(1200000)).toBe("1.2jt");
      expect(formatCompactIDR(1500000)).toBe("1.5jt");
      expect(formatCompactIDR(1550000)).toBe("1.6jt");
      expect(formatCompactIDR(99900000)).toBe("99.9jt");
      expect(formatCompactIDR(100000000)).toBe("100jt");

      // Billions / Trillions (M)
      expect(formatCompactIDR(1000000000)).toBe("1M");
      expect(formatCompactIDR(2500000000)).toBe("2.5M");
      expect(formatCompactIDR(100000000000)).toBe("100M");
      expect(formatCompactIDR(1000000000000)).toBe("1000M"); // 1 Trillion
    });

    it("formats standard Indonesian Rupiah accurately in formatFullIDR", () => {
      expect(formatFullIDR(0)).toBe("Rp 0");
      expect(formatFullIDR(65000)).toBe("Rp 65.000");
      expect(formatFullIDR(1500000)).toBe("Rp 1.500.000");
      expect(formatFullIDR(2500000000)).toBe("Rp 2.500.000.000");
      expect(formatFullIDR(NaN)).toBe("Rp 0");
    });

    it("formats Indonesian long dates reliably with formatIndonesianDate", () => {
      expect(formatIndonesianDate("2026-11-08")).toBe("Minggu, 8 November 2026");
      expect(formatIndonesianDate("2024-02-29")).toBe("Kamis, 29 Februari 2024");
      expect(formatIndonesianDate("2026-01-01")).toBe("Kamis, 1 Januari 2026");
      expect(formatIndonesianDate("2026-12-31")).toBe("Kamis, 31 Desember 2026");
      expect(formatIndonesianDate("")).toBe("");
      expect(formatIndonesianDate("invalid-date")).toBe("invalid-date");
    });
  });

  // =========================================================================
  // Area 4: Event Pill Transformation & Category Theming Resilience
  // =========================================================================
  describe("Area 4: Event Pill Transformation & Category Theming Resilience", () => {
    it("formats event pill text with description and compact amount fallback", () => {
      // Normal with description
      const txNormal: Transaction = {
        id: "t1",
        type: "EXPENSE",
        amount: 65000,
        category: "Kuliner",
        description: "Makan Siang Soto Ayam",
        date: "2026-11-08",
        wallet_id: "w-1",
      };
      expect(formatTransactionCompact(txNormal)).toBe("Makan Siang Soto Ayam • 65rb");

      // Missing description -> uses category
      const txNoDesc = {
        id: "t2",
        type: "EXPENSE",
        amount: 1500000,
        category: "Investasi",
        date: "2026-11-08",
        wallet_id: "w-1",
      } as unknown as Transaction;
      expect(formatTransactionCompact(txNoDesc)).toBe("Investasi • 1.5jt");

      // Missing description and category -> uses "Transaksi"
      const txEmpty = {
        id: "t3",
        type: "EXPENSE",
        amount: 25000,
        date: "2026-11-08",
        wallet_id: "w-1",
      } as unknown as Transaction;
      expect(formatTransactionCompact(txEmpty)).toBe("Transaksi • 25rb");

      // Description with leading/trailing whitespace
      const txWhitespace: Transaction = {
        id: "t4",
        type: "EXPENSE",
        amount: 30000,
        category: "Kuliner",
        description: "   Kopi Susu   ",
        date: "2026-11-08",
        wallet_id: "w-1",
      };
      expect(formatTransactionCompact(txWhitespace)).toBe("Kopi Susu • 30rb");
    });

    it("verifies all palette themes provide valid color tokens without empty values", () => {
      for (const [key, theme] of Object.entries(CATEGORY_COLOR_THEMES)) {
        expect(theme.name).toBe(key);
        expect(theme.bg).toBeTruthy();
        expect(theme.text).toBeTruthy();
        expect(theme.border).toBeTruthy();
        expect(theme.dot).toBeTruthy();
        expect(theme.badgeClass).toBeTruthy();
      }
    });

    it("maps keyword variants and casing to the correct theme in getCategoryColorTheme", () => {
      expect(getCategoryColorTheme("Makan Pagi").name).toBe("Kuliner");
      expect(getCategoryColorTheme("KULINER").name).toBe("Kuliner");
      expect(getCategoryColorTheme("kopi kenangan").name).toBe("Kuliner");
      expect(getCategoryColorTheme("Supermarket").name).toBe("Belanja");
      expect(getCategoryColorTheme("Tiket Pesawat").name).toBe("Transportasi");
      expect(getCategoryColorTheme("Tagihan Listrik").name).toBe("Tagihan");
      expect(getCategoryColorTheme("Nonton Bioskop").name).toBe("Hiburan");
      expect(getCategoryColorTheme("Dokter Gigi").name).toBe("Kesehatan");
      expect(getCategoryColorTheme("Gaji Pokok").name).toBe("Gaji");
      expect(getCategoryColorTheme("Reksadana Saham").name).toBe("Investasi");
      expect(getCategoryColorTheme("Pindah Saldo").name).toBe("Transfer");
    });

    it("deterministically hashes unknown categories and safely handles empty input", () => {
      // Determinism check: calling 50 times returns identical theme
      const custom1 = getCategoryColorTheme("Zakat Fitrah 1447H");
      for (let i = 0; i < 50; i++) {
        expect(getCategoryColorTheme("Zakat Fitrah 1447H")).toBe(custom1);
      }

      // Safe empty string / null handling
      const emptyTheme = getCategoryColorTheme("");
      expect(emptyTheme).toBeDefined();
      expect(emptyTheme.bg).toBeTruthy();

      const nullTheme = getCategoryColorTheme(null as any);
      expect(nullTheme).toBeDefined();
      expect(nullTheme.bg).toBeTruthy();
    });
  });

  // =========================================================================
  // Area 5: High-Density Transaction Stress & UI Interaction Testing
  // =========================================================================
  describe("Area 5: High-Density Transaction Stress & UI Interaction Testing", () => {
    it("handles 50 transactions on a single date cell and renders overflow badge (+48 lainnya)", () => {
      // 50 transactions on 2026-11-15
      const HIGH_DENSITY_TXS: Transaction[] = Array.from({ length: 50 }, (_, i) => ({
        id: `dense-tx-${i + 1}`,
        type: "EXPENSE",
        amount: 10000 * (i + 1),
        category: i % 2 === 0 ? "Kuliner" : "Belanja",
        description: `Transaksi Ke-${i + 1}`,
        date: "2026-11-15",
        wallet_id: "w-bca",
        wallet_name: "BCA",
      }));

      render(
        <FinancialCalendar
          transactions={HIGH_DENSITY_TXS}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Verify date cell 15 exists
      const cell15 = screen.getByRole("gridcell", {
        name: /15 November 2026/i,
      });
      expect(cell15).toBeTruthy();

      // Total daily spending = sum(10000 * (1..50)) = 10000 * (50 * 51 / 2) = 12,750,000 = 12.8jt
      const spendingBadges = within(cell15).getAllByText(/12\.8jt|13jt/i);
      expect(spendingBadges.length).toBeGreaterThan(0);

      // Check overflow badge "+48 lainnya"
      const overflowBadge = within(cell15).getByText("+48 lainnya");
      expect(overflowBadge).toBeTruthy();

      // Click overflow badge to open DayBreakdownDialog
      fireEvent.click(overflowBadge);

      // Verify dialog opened and contains all 50 transactions
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(screen.getByText("Transaksi Ke-1")).toBeTruthy();
      expect(screen.getByText("Transaksi Ke-50")).toBeTruthy();
    });

    it("dynamically manages category toggling in standalone CalendarSidebar", () => {
      const TEST_TXS: Transaction[] = [
        { id: "t-1", type: "EXPENSE", amount: 65000, category: "Kuliner", description: "Soto", date: "2026-11-08", wallet_id: "w-1" },
        { id: "t-2", type: "EXPENSE", amount: 120000, category: "Belanja", description: "Kemeja", date: "2026-11-08", wallet_id: "w-1" },
      ];
      const cats = getDistinctCategories(TEST_TXS);
      const summary = calculateMonthlySummary(TEST_TXS, 2026, 11);
      let selectedCats = new Set(["Kuliner", "Belanja"]);

      render(
        <CalendarSidebar
          year={2026}
          month={11}
          selectedDate="2026-11-08"
          transactions={TEST_TXS}
          distinctCategories={cats}
          selectedCategories={selectedCats}
          onCategoryToggle={(c) => {}}
          onSelectAllCategories={() => { selectedCats = new Set(["Kuliner", "Belanja"]); }}
          onClearAllCategories={() => { selectedCats = new Set(); }}
          onDateSelect={() => {}}
          monthlySummary={summary}
        />
      );

      // Check initial state
      expect(screen.getByText("Kuliner")).toBeTruthy();
      expect(screen.getByText("Belanja")).toBeTruthy();

      // Click "Hapus Semua" button in sidebar
      const clearAllBtn = screen.getByRole("button", { name: /Hapus Semua/i });
      fireEvent.click(clearAllBtn);
      expect(selectedCats.size).toBe(0);

      // Click "Pilih Semua" to restore
      const selectAllBtn = screen.getByRole("button", { name: /Pilih Semua/i });
      fireEvent.click(selectAllBtn);
      expect(selectedCats.size).toBe(2);
    });

    it("safely handles empty month with zero transactions", () => {
      render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2026}
          initialMonth={11}
        />
      );

      // Daily spending badges should not exist on any cell
      const badges = document.querySelectorAll('[data-slot="spending-badge"]');
      expect(badges.length).toBe(0);

      // Event pills should not exist
      const pills = document.querySelectorAll('[data-slot="event-pill"]');
      expect(pills.length).toBe(0);

      // Clicking cell opens empty state dialog
      const cell10 = screen.getByRole("gridcell", { name: /10 November 2026/i });
      fireEvent.click(cell10);

      expect(screen.getByText(/Belum ada transaksi pada tanggal ini/i)).toBeTruthy();
    });
  });

  // =========================================================================
  // Area 6: Invariants & Layout Conformance
  // =========================================================================
  describe("Area 6: Invariants & Layout Conformance", () => {
    it("strictly preserves mobile bottom navigation bar items in AppLayout (excluding investments)", () => {
      const auth = createMockAuthContext();
      render(
        <AuthContext.Provider value={auth}>
          <MemoryRouter initialEntries={["/"]}>
            <AppLayout>
              <div>Test Content</div>
            </AppLayout>
          </MemoryRouter>
        </AuthContext.Provider>
      );

      // Mobile bottom nav element
      const mobileNav = document.querySelector("nav.lg\\:hidden");
      expect(mobileNav).toBeTruthy();

      const navLinks = mobileNav!.querySelectorAll("a");
      expect(navLinks.length).toBe(4);

      const labels = Array.from(navLinks).map((a) => a.textContent?.trim());
      expect(labels).toEqual(["Dashboard", "Budget", "Transaksi", "Inbox"]);
    });

    it("strictly verifies all CardContent elements use px-(--card-spacing) without forbidden p-4/py-4", () => {
      render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2026}
          initialMonth={11}
        />
      );

      const cardContents = document.querySelectorAll('[data-slot="card-content"]');
      expect(cardContents.length).toBeGreaterThan(0);

      for (const cc of Array.from(cardContents)) {
        const cls = cc.getAttribute("class") || "";
        expect(cls).toContain("px-(--card-spacing)");
        // Invariant: Forbidden legacy padding classes
        expect(cls.split(" ")).not.toContain("p-4");
        expect(cls.split(" ")).not.toContain("py-4");
      }
    });

    it("verifies ARIA tree compliance for grid, columnheaders, and gridcells", () => {
      render(
        <FinancialCalendar
          transactions={[]}
          initialYear={2026}
          initialMonth={11}
        />
      );

      const grid = screen.getByRole("grid", { name: /Kalender November 2026/i });
      expect(grid).toBeTruthy();

      const headers = screen.getAllByRole("columnheader");
      expect(headers.length).toBe(7);
      expect(headers.map((h) => h.textContent)).toEqual(["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]);

      const cells = screen.getAllByRole("gridcell");
      expect(cells.length === 35 || cells.length === 42).toBe(true);
    });
  });
});
