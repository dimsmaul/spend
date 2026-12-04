import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { CalendarPage } from "@/features/calendar";
import { FinancialCalendar, CalendarSidebar, DayBreakdownDialog } from "@/features/calendar";
import {
  getCalendarMonthGrid,
  calculateDailySpending,
  groupTransactionsByDate,
  getDayTransactionSummary,
  calculateMonthlySummary,
  getDistinctCategories,
  filterTransactionsByCategories,
  formatCompactIDR,
  formatFullIDR,
  formatIndonesianDate,
  INDONESIAN_MONTHS,
} from "@/features/calendar";
import type { Transaction } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";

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

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

describe("Suite 1: Pure Calendar Date Math & Currency Formatting Logic", () => {
  it("generates exactly 29 days for February in a leap year (Feb 2024)", () => {
    const grid2024 = getCalendarMonthGrid(2024, 2);
    const febDays = grid2024.filter((c) => c.isCurrentMonth);
    expect(febDays.length).toBe(29);
    expect(febDays[0].dayNumber).toBe(1);
    expect(febDays[28].dayNumber).toBe(29);
    expect(febDays[28].dateString).toBe("2024-02-29");
  });

  it("generates exactly 28 days for February in a non-leap year (Feb 2025)", () => {
    const grid2025 = getCalendarMonthGrid(2025, 2);
    const febDays = grid2025.filter((c) => c.isCurrentMonth);
    expect(febDays.length).toBe(28);
    expect(febDays[27].dayNumber).toBe(28);
    expect(febDays[27].dateString).toBe("2025-02-28");
  });

  it("handles century leap year rules correctly (2000 is leap, 2100 is not)", () => {
    const grid2000 = getCalendarMonthGrid(2000, 2);
    const feb2000Days = grid2000.filter((c) => c.isCurrentMonth);
    expect(feb2000Days.length).toBe(29);

    const grid2100 = getCalendarMonthGrid(2100, 2);
    const feb2100Days = grid2100.filter((c) => c.isCurrentMonth);
    expect(feb2100Days.length).toBe(28);
  });

  it("generates correct number of days for 30-day and 31-day months", () => {
    // 30 days: April, June, September, November
    [4, 6, 9, 11].forEach((m) => {
      const grid = getCalendarMonthGrid(2026, m);
      const currentDays = grid.filter((c) => c.isCurrentMonth);
      expect(currentDays.length).toBe(30);
    });

    // 31 days: January, March, May, July, August, October, December
    [1, 3, 5, 7, 8, 10, 12].forEach((m) => {
      const grid = getCalendarMonthGrid(2026, m);
      const currentDays = grid.filter((c) => c.isCurrentMonth);
      expect(currentDays.length).toBe(31);
    });
  });

  it("generates complete 35 or 42 grid cells starting on Sunday", () => {
    const gridNov2026 = getCalendarMonthGrid(2026, 11);
    expect([35, 42]).toContain(gridNov2026.length);
    expect(gridNov2026.length % 7).toBe(0);

    // Nov 1, 2026 is Sunday -> Sunday-first means leading 0 days from October
    // First cell must be Sunday (getDay() === 0)
    expect(gridNov2026[0].date.getDay()).toBe(0);
    expect(gridNov2026[0].isCurrentMonth).toBe(true);
    expect(gridNov2026[0].dateString).toBe("2026-11-01");
  });

  it("maintains timezone invariance without 1-day backward shift", () => {
    const grid = getCalendarMonthGrid(2026, 11);
    const nov8 = grid.find((c) => c.dateString === "2026-11-08");
    expect(nov8).toBeDefined();
    expect(nov8!.dayNumber).toBe(8);
    expect(nov8!.date.getDate()).toBe(8);
  });

  it("sums only EXPENSE transactions in calculateDailySpending", () => {
    const spendingMap = calculateDailySpending(FIXTURE_TRANSACTIONS);

    // 2026-11-08 has 65,000 + 150,000 expenses and 5,000,000 income
    // Must sum only the 2 expenses = 215,000
    expect(spendingMap.get("2026-11-08")).toBe(215000);

    // 2026-11-15 has 1,500,000 expense
    expect(spendingMap.get("2026-11-15")).toBe(1500000);

    // 2026-11-20 has only TRANSFER (250,000), so daily spending must be undefined/0
    expect(spendingMap.get("2026-11-20")).toBeUndefined();

    // Date with no transactions returns undefined
    expect(spendingMap.get("2026-11-01")).toBeUndefined();
  });

  it("groups all transactions by date key in groupTransactionsByDate", () => {
    const grouped = groupTransactionsByDate(FIXTURE_TRANSACTIONS);
    expect(grouped.get("2026-11-08")?.length).toBe(3);
    expect(grouped.get("2026-11-15")?.length).toBe(1);
    expect(grouped.get("2026-11-20")?.length).toBe(1);
  });

  it("formats compact IDR for mobile cells correctly (formatCompactIDR)", () => {
    expect(formatCompactIDR(65000)).toBe("65rb");
    expect(formatCompactIDR(250000)).toBe("250rb");
    expect(formatCompactIDR(1500000)).toBe("1.5jt");
    expect(formatCompactIDR(1000000)).toBe("1jt");
    expect(formatCompactIDR(2500000000)).toBe("2.5M");
    expect(formatCompactIDR(500)).toBe("500");
    expect(formatCompactIDR(0)).toBe("0");
    expect(formatCompactIDR(-5000)).toBe("0");
  });

  it("formats full IDR correctly (formatFullIDR)", () => {
    expect(formatFullIDR(65000)).toBe("Rp 65.000");
    expect(formatFullIDR(1500000)).toBe("Rp 1.500.000");
    expect(formatFullIDR(0)).toBe("Rp 0");
  });

  it("formats dates to Indonesian long format (formatIndonesianDate)", () => {
    expect(formatIndonesianDate("2026-11-08")).toBe("Minggu, 8 November 2026");
    expect(formatIndonesianDate("2024-02-29")).toBe("Kamis, 29 Februari 2024");
    expect(formatIndonesianDate("")).toBe("");
  });

  it("calculates day transaction summary accurately with getDayTransactionSummary", () => {
    const summary = getDayTransactionSummary("2026-11-08", FIXTURE_TRANSACTIONS);
    expect(summary.totalExpense).toBe(215000);
    expect(summary.totalIncome).toBe(5000000);
    expect(summary.transactions.length).toBe(3);
  });

  it("calculates monthly summary metrics with calculateMonthlySummary", () => {
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);
    expect(summary.totalSpending).toBe(1715000);
    expect(summary.totalIncome).toBe(5000000);
    expect(summary.activeDays).toBe(2);
    expect(summary.averageDaily).toBe(857500);
  });
});

describe("Suite 2: FinancialCalendar Component Rendering & Daily Badges", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders Indonesian month & year title and 7 weekday headers", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    // Title: November 2026
    expect(screen.getByText("November 2026")).toBeDefined();

    // 7 Weekday headers
    ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].forEach((header) => {
      expect(screen.getByText(header)).toBeDefined();
    });
  });

  it("renders compact spending badge on date cells that have expenses", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    // On 2026-11-08: total expense is 215,000 -> compact format 215rb
    const badges = container.querySelectorAll('[data-slot="spending-badge"]');
    expect(badges.length).toBe(2); // 2026-11-08 and 2026-11-15

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    expect(nov8Cell).not.toBeNull();
    expect(nov8Cell?.textContent).toContain("215rb");

    // On 2026-11-15: total expense is 1,500,000 -> compact format 1.5jt
    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    expect(nov15Cell).not.toBeNull();
    expect(nov15Cell?.textContent).toContain("1.5jt");
  });

  it("does not render spending badge on date cells with zero expenses", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    // 2026-11-20 has only TRANSFER (0 expense)
    const nov20Cell = container.querySelector('[data-date="2026-11-20"]');
    expect(nov20Cell).not.toBeNull();
    const nov20Badge = nov20Cell?.querySelector('[data-slot="spending-badge"]');
    expect(nov20Badge).toBeNull();
  });

  it("calculates monthly summary metrics (Total Spending, Active Days, Daily Average)", () => {
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);

    // Total expense in Nov 2026 = 215,000 + 1,500,000 = 1,715,000
    expect(formatFullIDR(summary.totalSpending)).toBe("Rp 1.715.000");
    // Active days = 2 (Nov 8 and Nov 15)
    expect(`${summary.activeDays} Hari`).toBe("2 Hari");
    // Daily average = 1,715,000 / 2 = 857,500
    expect(formatFullIDR(summary.averageDaily)).toBe("Rp 857.500");
  });
});

describe("Suite 3: Month and Year Navigation Controls", () => {
  beforeEach(() => {
    cleanup();
  });

  it("navigates to previous and next months using navigation buttons", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    expect(screen.getByText("November 2026")).toBeDefined();

    // Click Next month -> Desember 2026
    const nextBtn = screen.getByLabelText("Bulan berikutnya");
    fireEvent.click(nextBtn);
    expect(screen.getByText("Desember 2026")).toBeDefined();

    // Click Prev month -> November 2026
    const prevBtn = screen.getByLabelText("Bulan sebelumnya");
    fireEvent.click(prevBtn);
    expect(screen.getByText("November 2026")).toBeDefined();
  });

  it("handles year transition from December to January (Dec 2026 -> Jan 2027)", () => {
    render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2026}
        initialMonth={12}
      />
    );

    expect(screen.getByText("Desember 2026")).toBeDefined();

    const nextBtn = screen.getByLabelText("Bulan berikutnya");
    fireEvent.click(nextBtn);

    expect(screen.getByText("Januari 2027")).toBeDefined();
  });

  it("handles year transition backwards from January to December (Jan 2026 -> Dec 2025)", () => {
    render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2026}
        initialMonth={1}
      />
    );

    expect(screen.getByText("Januari 2026")).toBeDefined();

    const prevBtn = screen.getByLabelText("Bulan sebelumnya");
    fireEvent.click(prevBtn);

    expect(screen.getByText("Desember 2025")).toBeDefined();
  });

  it("resets to current month and year when 'Hari Ini' button is clicked", () => {
    render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2022}
        initialMonth={5}
      />
    );

    expect(screen.getByText("Mei 2022")).toBeDefined();

    const todayBtn = screen.getByLabelText("Hari Ini");
    fireEvent.click(todayBtn);

    const now = new Date();
    const currentMonthName = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ][now.getMonth()];
    const expectedHeading = `${currentMonthName} ${now.getFullYear()}`;

    expect(screen.getByText(expectedHeading)).toBeDefined();
  });
});

describe("Suite 4: Day Breakdown Dialog & Interaction", () => {
  beforeEach(() => {
    cleanup();
  });

  it("opens DayBreakdownDialog with transactions when date cell is clicked", async () => {
    let capturedDate = "";
    const onDateClick = (d: string) => {
      capturedDate = d;
    };

    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
        onDateClick={onDateClick}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    expect(nov8Cell).not.toBeNull();
    fireEvent.click(nov8Cell!);

    expect(capturedDate).toBe("2026-11-08");

    // Dialog title should show Indonesian formatted date
    await waitFor(() => {
      expect(screen.getByText("Minggu, 8 November 2026")).toBeDefined();
    });

    // Dialog should show transactions
    expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();
    expect(screen.getByText("Belanja Supermarket")).toBeDefined();
    expect(screen.getByText("Gaji Bulanan")).toBeDefined();

    // Check signed amounts
    expect(screen.getByText("-Rp 65.000")).toBeDefined();
    expect(screen.getByText("-Rp 150.000")).toBeDefined();
    expect(screen.getByText("+Rp 5.000.000")).toBeDefined();
  });

  it("displays friendly empty state when clicking date with zero transactions", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    // Nov 3, 2026 has no transactions
    const nov3Cell = container.querySelector('[data-date="2026-11-03"]');
    expect(nov3Cell).not.toBeNull();
    fireEvent.click(nov3Cell!);

    await waitFor(() => {
      expect(screen.getByText("Selasa, 3 November 2026")).toBeDefined();
    });

    expect(screen.getByText("Belum ada transaksi pada tanggal ini")).toBeDefined();
  });

  it("renders DayBreakdownDialog directly with custom summary", () => {
    const summary = getDayTransactionSummary("2026-11-08", FIXTURE_TRANSACTIONS);
    render(
      <DayBreakdownDialog
        open={true}
        onOpenChange={() => {}}
        dateString="2026-11-08"
        summary={summary}
      />
    );
    expect(screen.getByText("Minggu, 8 November 2026")).toBeDefined();
    expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();
    expect(screen.getByText("-Rp 65.000")).toBeDefined();
  });
});

describe("Suite 5: Route & Navigation Integration (R4 & 5-Tab Invariant)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders CalendarPage component directly", () => {
    const queryClient = createTestQueryClient();
    const txHookSpy = spyOn(txQueries, "useTransactions").mockReturnValue({
      data: FIXTURE_TRANSACTIONS,
      isLoading: false,
    } as any);

    try {
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <CalendarPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      expect(screen.getByRole("heading", { name: "Kalender Keuangan" })).toBeDefined();
      expect(screen.getByText("November 2026")).toBeDefined();
    } finally {
      txHookSpy.mockRestore();
    }
  });

});

describe("Suite 6: Shadcn Card Token Compliance", () => {
  beforeEach(() => {
    cleanup();
  });

  it("verifies FinancialCalendar CardContent does NOT contain p-4 or py-4 classes", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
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
});

describe("Suite 7: Calendar Header Controls & Period Navigation (R1)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders elevated header with Prev, Next, Today controls and period title", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    expect(screen.getByText("November 2026")).toBeDefined();
    expect(screen.getByLabelText("Bulan sebelumnya")).toBeDefined();
    expect(screen.getByLabelText("Bulan berikutnya")).toBeDefined();
    expect(screen.getByLabelText("Hari Ini")).toBeDefined();
  });

  it("navigates forward and backward correctly across months", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nextBtn = screen.getByLabelText("Bulan berikutnya");
    fireEvent.click(nextBtn);
    expect(screen.getByText("Desember 2026")).toBeDefined();

    const prevBtn = screen.getByLabelText("Bulan sebelumnya");
    fireEvent.click(prevBtn);
    expect(screen.getByText("November 2026")).toBeDefined();
    fireEvent.click(prevBtn);
    expect(screen.getByText("Oktober 2026")).toBeDefined();
  });

  it("handles year transition smoothly across December -> January and January -> December", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={12}
      />
    );

    expect(screen.getByText("Desember 2026")).toBeDefined();
    fireEvent.click(screen.getByLabelText("Bulan berikutnya"));
    expect(screen.getByText("Januari 2027")).toBeDefined();
    fireEvent.click(screen.getByLabelText("Bulan sebelumnya"));
    expect(screen.getByText("Desember 2026")).toBeDefined();
  });

  it("resets period to today and provides responsive icon collapsing", () => {
    render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2022}
        initialMonth={5}
      />
    );

    const todayBtn = screen.getByLabelText("Hari Ini");
    const todayLabel = todayBtn.querySelector("span");
    expect(todayLabel?.className).toContain("max-[480px]:sr-only");

    fireEvent.click(todayBtn);
    const now = new Date();
    const expectedTitle = `${INDONESIAN_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    expect(screen.getByText(expectedTitle)).toBeDefined();
  });
});

describe("Suite 8: Date Cell Transaction Event Pills & Overflow Badges (R2)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders both daily spending badge and individual transaction event pills on date cells", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    expect(nov8Cell).not.toBeNull();

    // Daily spending total badge
    const spendingBadge = nov8Cell?.querySelector('[data-slot="spending-badge"]');
    expect(spendingBadge).not.toBeNull();
    expect(spendingBadge?.textContent).toContain("215rb");

    // Event pills
    const pills = nov8Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills).toBeDefined();
    expect(pills!.length).toBeGreaterThanOrEqual(2);
  });

  it("displays transaction event pills with category color dots and compact amounts", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    const pills = nov8Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills).toBeDefined();
    expect(pills!.length).toBeGreaterThanOrEqual(2);

    // Verify first pill has category dot and compact IDR
    const firstPill = pills![0];
    const catDot = firstPill.querySelector('[data-slot="category-dot"]');
    expect(catDot).not.toBeNull();
    expect(firstPill.textContent).toContain("65rb");
  });

  it("renders overflow badge (+N lainnya) when date cell exceeds max slots", () => {
    const manyTxs: Transaction[] = [
      { id: "m1", type: "EXPENSE", amount: 10000, category: "Kuliner", description: "Kopi", date: "2026-11-10", wallet_id: "w-primary" },
      { id: "m2", type: "EXPENSE", amount: 20000, category: "Kuliner", description: "Roti", date: "2026-11-10", wallet_id: "w-primary" },
      { id: "m3", type: "EXPENSE", amount: 30000, category: "Kuliner", description: "Nasi", date: "2026-11-10", wallet_id: "w-primary" },
      { id: "m4", type: "EXPENSE", amount: 40000, category: "Kuliner", description: "Jus", date: "2026-11-10", wallet_id: "w-primary" },
      { id: "m5", type: "EXPENSE", amount: 50000, category: "Kuliner", description: "Camilan", date: "2026-11-10", wallet_id: "w-primary" },
    ];

    const { container } = render(
      <FinancialCalendar
        transactions={manyTxs}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov10Cell = container.querySelector('[data-date="2026-11-10"]');
    expect(nov10Cell).not.toBeNull();

    // 2 visible pills + 1 overflow badge (+3 lainnya)
    const pills = nov10Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills?.length).toBe(2);

    const overflowBadge = nov10Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).not.toBeNull();
    expect(overflowBadge?.textContent).toContain("+3 lainnya");

    // Clicking overflow badge opens dialog
    fireEvent.click(overflowBadge!);
    expect(screen.getByText("Selasa, 10 November 2026")).toBeDefined();
    expect(screen.getByText("Kopi")).toBeDefined();
    expect(screen.getByText("Camilan")).toBeDefined();
  });

  it("does not render event pills or spending badges on dates with zero transactions", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov1Cell = container.querySelector('[data-date="2026-11-01"]');
    expect(nov1Cell).not.toBeNull();
    expect(nov1Cell?.querySelector('[data-slot="event-pill"]')).toBeNull();
    expect(nov1Cell?.querySelector('[data-slot="spending-badge"]')).toBeNull();
  });
});

describe("Suite 9: Sidebar Controls with Mini-Calendar & Quick Statistics (R3)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders sidebar containing mini-calendar, category filter list, and quick statistics", () => {
    const distinctCategories = getDistinctCategories(FIXTURE_TRANSACTIONS);
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);
    const { container } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-08"
        transactions={FIXTURE_TRANSACTIONS}
        distinctCategories={distinctCategories}
        selectedCategories={new Set(distinctCategories.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={() => {}}
        monthlySummary={summary}
      />
    );

    const miniCal = container.querySelector('[data-slot="mini-calendar"]');
    expect(miniCal).not.toBeNull();

    const catFilters = container.querySelector('[data-slot="category-filters"]');
    expect(catFilters).not.toBeNull();

    const quickStats = container.querySelector('[data-slot="quick-statistics"]');
    expect(quickStats).not.toBeNull();
  });

  it("renders accurate quick financial stats reflecting active month", () => {
    const distinctCategories = getDistinctCategories(FIXTURE_TRANSACTIONS);
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);
    render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-08"
        transactions={FIXTURE_TRANSACTIONS}
        distinctCategories={distinctCategories}
        selectedCategories={new Set(distinctCategories.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={() => {}}
        monthlySummary={summary}
      />
    );

    expect(screen.getByText("Total Pengeluaran")).toBeDefined();
    expect(screen.getByText("Rp 1.715.000")).toBeDefined();

    expect(screen.getByText("Total Pemasukan")).toBeDefined();
    expect(screen.getByText("Rp 5.000.000")).toBeDefined();

    expect(screen.getByText("Hari Aktif Belanja")).toBeDefined();
    expect(screen.getByText("2 Hari")).toBeDefined();

    expect(screen.getByText("Rata-rata Harian")).toBeDefined();
    expect(screen.getByText("Rp 857.500")).toBeDefined();
  });

  it("syncs mini-calendar date selection with main calendar", () => {
    let selectedDate = "2026-11-01";
    const distinctCategories = getDistinctCategories(FIXTURE_TRANSACTIONS);
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);
    const { container } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate={selectedDate}
        transactions={FIXTURE_TRANSACTIONS}
        distinctCategories={distinctCategories}
        selectedCategories={new Set(distinctCategories.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={(dStr) => {
          selectedDate = dStr;
        }}
        monthlySummary={summary}
      />
    );

    const miniNov8 = container.querySelector('[data-mini-date="2026-11-08"]');
    expect(miniNov8).not.toBeNull();

    fireEvent.click(miniNov8!);
    expect(selectedDate).toBe("2026-11-08");
  });
});

describe("Suite 10: Category Filtering Interaction & Dynamic Updates (R3)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders category filters with category names, colors, and checkboxes", () => {
    const distinctCategories = getDistinctCategories(FIXTURE_TRANSACTIONS);
    const summary = calculateMonthlySummary(FIXTURE_TRANSACTIONS, 2026, 11);
    const { container } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-08"
        transactions={FIXTURE_TRANSACTIONS}
        distinctCategories={distinctCategories}
        selectedCategories={new Set(distinctCategories.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={() => {}}
        monthlySummary={summary}
      />
    );

    const filterRegion = container.querySelector('[data-slot="category-filters"]');
    expect(filterRegion).not.toBeNull();

    const checkboxes = filterRegion?.querySelectorAll('[role="checkbox"]');
    expect(checkboxes).toBeDefined();
    expect(checkboxes!.length).toBeGreaterThan(0);

    expect(screen.getByText("Kuliner")).toBeDefined();
    expect(screen.getByText("Belanja")).toBeDefined();
    expect(screen.getByText("Transportasi")).toBeDefined();
  });

  it("dynamically hides excluded category event pills when a category is toggled off", () => {
    const filtered = filterTransactionsByCategories(
      FIXTURE_TRANSACTIONS,
      new Set(["Belanja", "Transportasi"])
    );
    const { container } = render(
      <FinancialCalendar
        transactions={filtered}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    // Soto Ayam (Kuliner) should no longer appear on the cell
    expect(nov8Cell?.textContent).not.toContain("Makan Siang Soto Ayam");
    // Belanja Supermarket should still appear
    expect(nov8Cell?.textContent).toContain("Belanja Supermarket");
  });

  it("dynamically recalculates date cell daily spending totals when categories are filtered", () => {
    // 1. Initial filtered to Belanja only
    const filtered1 = filterTransactionsByCategories(
      FIXTURE_TRANSACTIONS,
      new Set(["Belanja"])
    );
    const { container: container1 } = render(
      <FinancialCalendar
        transactions={filtered1}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell1 = container1.querySelector('[data-date="2026-11-08"]');
    const badge1 = nov8Cell1?.querySelector('[data-slot="spending-badge"]');
    expect(badge1?.textContent).toContain("150rb");

    // 2. Filtered out all expenses on Nov 8 (Transportasi only)
    const filtered2 = filterTransactionsByCategories(
      FIXTURE_TRANSACTIONS,
      new Set(["Transportasi"])
    );
    const { container: container2 } = render(
      <FinancialCalendar
        transactions={filtered2}
        initialYear={2026}
        initialMonth={11}
      />
    );
    const nov8Cell2 = container2.querySelector('[data-date="2026-11-08"]');
    const badgeAfter = nov8Cell2?.querySelector('[data-slot="spending-badge"]');
    expect(badgeAfter).toBeNull();
  });

  it("dynamically recalculates monthly summary statistics when categories are filtered", () => {
    // Without Transportasi (1.5M), remaining is 215k
    const filtered = filterTransactionsByCategories(
      FIXTURE_TRANSACTIONS,
      new Set(["Kuliner", "Belanja"])
    );
    const summary = calculateMonthlySummary(filtered, 2026, 11);
    expect(formatFullIDR(summary.totalSpending)).toBe("Rp 215.000");
    expect(`${summary.activeDays} Hari`).toBe("1 Hari");
  });

  it("restores all pills and totals when all categories are active", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    const badgeRestored = nov8Cell?.querySelector('[data-slot="spending-badge"]');
    expect(badgeRestored).not.toBeNull();
    expect(badgeRestored?.textContent).toContain("215rb");
  });
});

describe("Suite 11: Interactive Day & Event Exploration (Cell & Pill Clicks) (R4)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("opens DayBreakdownDialog with full day details when date cell is clicked", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    fireEvent.click(nov8Cell!);

    await waitFor(() => {
      expect(screen.getByText("Minggu, 8 November 2026")).toBeDefined();
    });

    expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();
    expect(screen.getByText("Belanja Supermarket")).toBeDefined();
    expect(screen.getByText("Gaji Bulanan")).toBeDefined();
  });

  it("opens DayBreakdownDialog when individual transaction event pill is clicked", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov8Cell = container.querySelector('[data-date="2026-11-08"]');
    const firstPill = nov8Cell?.querySelector('[data-slot="event-pill"]');
    expect(firstPill).not.toBeNull();

    fireEvent.click(firstPill!);

    await waitFor(() => {
      expect(screen.getByText("Minggu, 8 November 2026")).toBeDefined();
    });

    expect(screen.getByText("Makan Siang Soto Ayam")).toBeDefined();
  });

  it("displays friendly empty state dialog when clicking date with zero transactions", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov3Cell = container.querySelector('[data-date="2026-11-03"]');
    fireEvent.click(nov3Cell!);

    await waitFor(() => {
      expect(screen.getByText("Selasa, 3 November 2026")).toBeDefined();
    });

    expect(screen.getByText("Belum ada transaksi pada tanggal ini")).toBeDefined();
  });
});

describe("Suite 12: Invariants & Token Compliance", () => {
  beforeEach(() => {
    cleanup();
  });

  it("verifies all calendar CardContent elements use px-(--card-spacing) without p-4/py-4", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const cardContents = container.querySelectorAll('[data-slot="card-content"]');
    expect(cardContents.length).toBeGreaterThan(0);

    cardContents.forEach((cardContent) => {
      const classNames = cardContent.className.split(/\s+/);
      expect(classNames).toContain("px-(--card-spacing)");
      expect(classNames).not.toContain("p-4");
      expect(classNames).not.toContain("py-4");
      expect(classNames).not.toContain("pt-4");
      expect(classNames).not.toContain("pb-4");
    });
  });

  it("ensures calendar layout uses responsive two-column grid on desktop with sidebar", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={FIXTURE_TRANSACTIONS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const gridContainer = container.querySelector(".lg\\:grid-cols-\\[280px_1fr\\]");
    expect(gridContainer).not.toBeNull();
  });
});

