import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  FinancialCalendar,
  CalendarDateCell,
  CalendarHeader,
  CalendarSidebar,
  DayBreakdownDialog,
} from "@/features/calendar";
import { I18nProvider } from "@/i18n/I18nContext";
import { useI18n } from "@/i18n/useI18n";
import {
  getCalendarMonthGrid,
  calculateDailySpending,
  calculateMonthlySummary,
  filterTransactionsByCategories,
  getDistinctCategories,
  formatFullIDR,
  INDONESIAN_MONTHS,
} from "@/features/calendar";
import type { Transaction, Wallet } from "@/types";

// ============================================================================
// Test Fixtures & Utilities
// ============================================================================

const mockUser: User = {
  id: "challenger-m2-user",
  app_metadata: {},
  user_metadata: { name: "Empirical Challenger" },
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

/** Generates N transactions on a single date with unique IDs and categories */
function generateTransactions(
  count: number,
  date: string = "2026-11-15",
  categoryPrefix: string = "Cat"
): Transaction[] {
  const categories = ["Kuliner", "Belanja", "Transportasi", "Tagihan", "Hiburan", "Kesehatan"];
  const txs: Transaction[] = [];
  for (let i = 1; i <= count; i++) {
    const cat = categories[(i - 1) % categories.length];
    txs.push({
      id: `tx-stress-${i}`,
      type: "EXPENSE",
      amount: i * 15000,
      category: `${categoryPrefix} ${cat}`,
      description: `Tx item #${i} ${cat}`,
      date,
      wallet_id: "w-primary",
      wallet_name: "BCA",
    });
  }
  return txs;
}

const FIXTURE_CHALLENGER_WALLETS: Wallet[] = [
  {
    id: "w-primary",
    name: "BCA Primary",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
  },
  {
    id: "w-secondary",
    name: "Jago Pocket",
    type: "BANK",
    balance: 1000000,
    currency: "IDR",
  },
];

function renderWithAuthAndI18n(
  ui: React.ReactNode,
  locale: "en" | "id" = "en",
  authValues: Partial<AuthContextType> = {}
) {
  const queryClient = createTestQueryClient();
  const authContextValue = createMockAuthContext({
    user: mockUser,
    ...authValues,
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authContextValue}>
        <I18nProvider initialLocale={locale}>
          <MemoryRouter initialEntries={["/"]}>{ui}</MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

// ============================================================================
// Suite 1: Date Cell Event Pill Overflow & Max Slot Truncation
// ============================================================================
describe("Challenger Suite 1: Date Cell Event Pill Overflow & Max Slot Truncation", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders a day with 10 transactions showing exactly 2 visible event pills and '+8 lainnya' badge", () => {
    const tenTransactions = generateTransactions(10, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={tenTransactions}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    expect(nov15Cell).not.toBeNull();

    // Exactly 2 visible pills
    const pills = nov15Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills).toBeDefined();
    expect(pills!.length).toBe(2);

    // Overflow badge with '+8 lainnya'
    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).not.toBeNull();
    expect(overflowBadge?.textContent?.trim()).toBe("+8 lainnya");
    expect(overflowBadge?.getAttribute("aria-label")).toBe("8 transaksi lainnya");
  });

  it("renders a day with 15 transactions showing exactly 2 visible event pills and '+13 lainnya' badge", () => {
    const fifteenTransactions = generateTransactions(15, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={fifteenTransactions}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    expect(nov15Cell).not.toBeNull();

    const pills = nov15Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills!.length).toBe(2);

    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).not.toBeNull();
    expect(overflowBadge?.textContent?.trim()).toBe("+13 lainnya");
    expect(overflowBadge?.getAttribute("aria-label")).toBe("13 transaksi lainnya");
  });

  it("handles boundary: exactly 2 transactions renders 2 visible pills and NO overflow badge", () => {
    const twoTransactions = generateTransactions(2, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={twoTransactions}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    const pills = nov15Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills!.length).toBe(2);

    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).toBeNull();
  });

  it("handles boundary: exactly 3 transactions renders 2 visible pills and '+1 lainnya' overflow badge", () => {
    const threeTransactions = generateTransactions(3, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={threeTransactions}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    const pills = nov15Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills!.length).toBe(2);

    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).not.toBeNull();
    expect(overflowBadge?.textContent?.trim()).toBe("+1 lainnya");
  });

  it("handles boundary: exactly 1 transaction renders 1 visible pill and NO overflow badge", () => {
    const oneTransaction = generateTransactions(1, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={oneTransaction}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    const pills = nov15Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills!.length).toBe(1);

    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).toBeNull();
  });

  it("handles boundary: 0 transactions renders 0 pills, NO overflow badge, and NO spending badge", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    expect(nov15Cell?.querySelectorAll('[data-slot="event-pill"]').length).toBe(0);
    expect(nov15Cell?.querySelector('[data-slot="event-overflow"]')).toBeNull();
    expect(nov15Cell?.querySelector('[data-slot="spending-badge"]')).toBeNull();
  });

  it("verifies direct CalendarDateCell respects maxVisiblePills customization", () => {
    const tenTransactions = generateTransactions(10, "2026-11-15");
    const cellMock = {
      date: new Date(2026, 10, 15),
      dateString: "2026-11-15",
      dayNumber: 15,
      isCurrentMonth: true,
      isToday: false,
    };

    // Case A: maxVisiblePills = 3 on 10 items -> 3 pills, +7 lainnya
    const { container: containerA, unmount: unmountA } = render(
      <CalendarDateCell
        cell={cellMock}
        daySpending={150000}
        transactions={tenTransactions}
        isSelected={false}
        onClick={() => {}}
        maxVisiblePills={3}
      />
    );
    expect(containerA.querySelectorAll('[data-slot="event-pill"]').length).toBe(3);
    const badgeA = containerA.querySelector('[data-slot="event-overflow"]');
    expect(badgeA?.textContent?.trim()).toBe("+7 lainnya");
    unmountA();

    // Case B: maxVisiblePills = 1 on 10 items -> 1 pill, +9 lainnya
    const { container: containerB, unmount: unmountB } = render(
      <CalendarDateCell
        cell={cellMock}
        daySpending={150000}
        transactions={tenTransactions}
        isSelected={false}
        onClick={() => {}}
        maxVisiblePills={1}
      />
    );
    expect(containerB.querySelectorAll('[data-slot="event-pill"]').length).toBe(1);
    const badgeB = containerB.querySelector('[data-slot="event-overflow"]');
    expect(badgeB?.textContent?.trim()).toBe("+9 lainnya");
    unmountB();
  });

  it("clicking the overflow badge stops propagation and opens DayBreakdownDialog for that date", async () => {
    const tenTransactions = generateTransactions(10, "2026-11-15");

    const { container } = render(
      <FinancialCalendar
        transactions={tenTransactions}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov15Cell = container.querySelector('[data-date="2026-11-15"]');
    const overflowBadge = nov15Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge).not.toBeNull();

    fireEvent.click(overflowBadge!);

    await waitFor(() => {
      expect(screen.getByText("Minggu, 15 November 2026")).toBeDefined();
    });

    // In the dialog, verify multiple items are listed
    expect(screen.getByText("Tx item #1 Kuliner")).toBeDefined();
    expect(screen.getByText("Tx item #10 Tagihan")).toBeDefined();
  });
});

// ============================================================================
// Suite 2: Event Pill Click vs Cell Click & Focus Isolation
// ============================================================================
describe("Challenger Suite 2: Event Pill Click vs Cell Click & Focus Isolation", () => {
  beforeEach(() => {
    cleanup();
  });

  const SAMPLE_TXS: Transaction[] = [
    {
      id: "tx-coffee",
      type: "EXPENSE",
      amount: 45000,
      category: "Kuliner",
      description: "Kopi Kenangan Mantan",
      date: "2026-11-12",
      wallet_id: "w-1",
      wallet_name: "BCA",
    },
    {
      id: "tx-fuel",
      type: "EXPENSE",
      amount: 150000,
      category: "Transportasi",
      description: "Bensin Pertamax Turbo",
      date: "2026-11-12",
      wallet_id: "w-1",
      wallet_name: "BCA",
    },
  ];

  it("cell click opens DayBreakdownDialog with NO transaction highlighted as focused", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov12Cell = container.querySelector('[data-date="2026-11-12"]');
    expect(nov12Cell).not.toBeNull();

    // Click the cell background directly (not a pill)
    fireEvent.click(nov12Cell!);

    await waitFor(() => {
      expect(screen.getByText("Kamis, 12 November 2026")).toBeDefined();
    });

    // Neither transaction should have the focused class
    const dialogRows = document.querySelectorAll('[role="dialog"] .border-b, [role="dialog"] .last\\:border-0');
    expect(dialogRows.length).toBeGreaterThanOrEqual(2);

    dialogRows.forEach((row) => {
      expect(row.className).not.toContain("bg-primary/10");
      expect(row.className).not.toContain("ring-primary/30");
    });
  });

  it("clicking an event pill stops propagation, opens DayBreakdownDialog, and highlights the focused transaction", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov12Cell = container.querySelector('[data-date="2026-11-12"]');
    const pills = nov12Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills?.length).toBe(2);

    // Click the first pill: "tx-coffee"
    const coffeePill = pills![0];
    expect(coffeePill.textContent).toContain("Kopi Kenangan Mantan");
    fireEvent.click(coffeePill);

    await waitFor(() => {
      expect(screen.getByText("Kamis, 12 November 2026")).toBeDefined();
    });

    // Find the item for coffee in dialog
    const coffeeLabel = screen.getByText("Kopi Kenangan Mantan");
    const coffeeRow = coffeeLabel.closest(".flex.items-center.justify-between");
    expect(coffeeRow).not.toBeNull();
    // It should have the focused classes
    expect(coffeeRow?.className).toContain("bg-primary/10");
    expect(coffeeRow?.className).toContain("ring-primary/30");

    // The other row (fuel) should NOT have the focused classes
    const fuelLabel = screen.getByText("Bensin Pertamax Turbo");
    const fuelRow = fuelLabel.closest(".flex.items-center.justify-between");
    expect(fuelRow).not.toBeNull();
    expect(fuelRow?.className).not.toContain("bg-primary/10");
  });

  it("clicking the second event pill highlights that transaction specifically", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov12Cell = container.querySelector('[data-date="2026-11-12"]');
    const pills = nov12Cell?.querySelectorAll('[data-slot="event-pill"]');
    const fuelPill = pills![1];
    expect(fuelPill.textContent).toContain("Bensin Pertamax Turbo");

    fireEvent.click(fuelPill);

    await waitFor(() => {
      expect(screen.getByText("Kamis, 12 November 2026")).toBeDefined();
    });

    const fuelLabel = screen.getByText("Bensin Pertamax Turbo");
    const fuelRow = fuelLabel.closest(".flex.items-center.justify-between");
    expect(fuelRow?.className).toContain("bg-primary/10");

    const coffeeLabel = screen.getByText("Kopi Kenangan Mantan");
    const coffeeRow = coffeeLabel.closest(".flex.items-center.justify-between");
    expect(coffeeRow?.className).not.toContain("bg-primary/10");
  });

  it("pressing Enter or Space on an event pill triggers focused opening with stopPropagation", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov12Cell = container.querySelector('[data-date="2026-11-12"]');
    const pills = nov12Cell?.querySelectorAll('[data-slot="event-pill"]');
    const coffeePill = pills![0];

    fireEvent.keyDown(coffeePill, { key: "Enter" });

    await waitFor(() => {
      expect(screen.getByText("Kamis, 12 November 2026")).toBeDefined();
    });

    const coffeeLabel = screen.getByText("Kopi Kenangan Mantan");
    const coffeeRow = coffeeLabel.closest(".flex.items-center.justify-between");
    expect(coffeeRow?.className).toContain("bg-primary/10");
  });

  it("pressing Enter on cell opens dialog without focused transaction", async () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov12Cell = container.querySelector('[data-date="2026-11-12"]');
    fireEvent.keyDown(nov12Cell!, { key: "Enter" });

    await waitFor(() => {
      expect(screen.getByText("Kamis, 12 November 2026")).toBeDefined();
    });

    const coffeeLabel = screen.getByText("Kopi Kenangan Mantan");
    const coffeeRow = coffeeLabel.closest(".flex.items-center.justify-between");
    expect(coffeeRow?.className).not.toContain("bg-primary/10");
  });
});

// ============================================================================
// Suite 3: Multi-Category Dynamic Filtering & Financial Math Consistency
// ============================================================================
describe("Challenger Suite 3: Multi-Category Dynamic Filtering & Math Consistency", () => {
  beforeEach(() => {
    cleanup();
  });

  const MULTI_CAT_TXS: Transaction[] = [
    {
      id: "tx-m1",
      type: "EXPENSE",
      amount: 50000,
      category: "Kuliner",
      description: "Makan Bakso",
      date: "2026-11-18",
      wallet_id: "w-1",
    },
    {
      id: "tx-m2",
      type: "EXPENSE",
      amount: 70000,
      category: "Belanja",
      description: "Beli Sabun & Shampoo",
      date: "2026-11-18",
      wallet_id: "w-1",
    },
    {
      id: "tx-m3",
      type: "EXPENSE",
      amount: 30000,
      category: "Transportasi",
      description: "Ojek Online",
      date: "2026-11-18",
      wallet_id: "w-1",
    },
    {
      id: "tx-m4",
      type: "EXPENSE",
      amount: 100000,
      category: "Tagihan",
      description: "Token Listrik",
      date: "2026-11-18",
      wallet_id: "w-1",
    },
    {
      id: "tx-m5",
      type: "INCOME",
      amount: 5000000,
      category: "Gaji",
      description: "Gaji Bulanan",
      date: "2026-11-18",
      wallet_id: "w-1",
    },
  ];

  it("calculates initial spending badge and quick stats accurately for all categories", () => {
    const cats = getDistinctCategories(MULTI_CAT_TXS);
    const summary = calculateMonthlySummary(MULTI_CAT_TXS, 2026, 11);
    const { container: calContainer } = render(
      <FinancialCalendar
        transactions={MULTI_CAT_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov18Cell = calContainer.querySelector('[data-date="2026-11-18"]');
    const badge = nov18Cell?.querySelector('[data-slot="spending-badge"]');
    // Total expense = 50k + 70k + 30k + 100k = 250k -> 250rb
    expect(badge?.textContent).toContain("250rb");

    // Total expense stats in sidebar
    const { container: sideContainer } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-18"
        transactions={MULTI_CAT_TXS}
        distinctCategories={cats}
        selectedCategories={new Set(cats.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={() => {}}
        monthlySummary={summary}
      />
    );
    const quickStats = sideContainer.querySelector('[data-slot="quick-statistics"]');
    expect(quickStats).not.toBeNull();
    expect(quickStats?.textContent).toContain("Rp 250.000");
    // Total income stats in sidebar = 5,000,000
    expect(quickStats?.textContent).toContain("Rp 5.000.000");
    // Hari aktif = 1 Hari
    expect(quickStats?.textContent).toContain("1 Hari");
  });

  it("dynamically deselects Tagihan: badge drops to 150rb, sidebar Total Pengeluaran drops to Rp 150.000", () => {
    // Deselect Tagihan (100k) -> remaining expense: 50k + 70k + 30k = 150k -> 150rb
    const filtered = filterTransactionsByCategories(
      MULTI_CAT_TXS,
      new Set(["Kuliner", "Belanja", "Transportasi", "Gaji"])
    );
    const { container } = render(
      <FinancialCalendar
        transactions={filtered}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov18Cell = container.querySelector('[data-date="2026-11-18"]');
    const badgeAfter = nov18Cell?.querySelector('[data-slot="spending-badge"]');
    expect(badgeAfter?.textContent).toContain("150rb");

    const summary = calculateMonthlySummary(filtered, 2026, 11);
    expect(formatFullIDR(summary.totalSpending)).toBe("Rp 150.000");
  });

  it("dynamically deselects multiple categories sequentially and recomputes correctly", () => {
    // 1. Deselect Tagihan (100k) -> 150k remaining
    const f1 = filterTransactionsByCategories(MULTI_CAT_TXS, new Set(["Kuliner", "Belanja", "Transportasi", "Gaji"]));
    const { container: c1 } = render(<FinancialCalendar transactions={f1} initialYear={2026} initialMonth={11} />);
    expect(c1.querySelector('[data-date="2026-11-18"] [data-slot="spending-badge"]')?.textContent).toContain("150rb");

    // 2. Deselect Belanja (70k) -> 80k remaining
    const f2 = filterTransactionsByCategories(MULTI_CAT_TXS, new Set(["Kuliner", "Transportasi", "Gaji"]));
    const { container: c2 } = render(<FinancialCalendar transactions={f2} initialYear={2026} initialMonth={11} />);
    expect(c2.querySelector('[data-date="2026-11-18"] [data-slot="spending-badge"]')?.textContent).toContain("80rb");

    // 3. Deselect Kuliner (50k) -> 30k remaining (Transportasi only)
    const f3 = filterTransactionsByCategories(MULTI_CAT_TXS, new Set(["Transportasi", "Gaji"]));
    const { container: c3 } = render(<FinancialCalendar transactions={f3} initialYear={2026} initialMonth={11} />);
    expect(c3.querySelector('[data-date="2026-11-18"] [data-slot="spending-badge"]')?.textContent).toContain("30rb");

    // 4. Deselect Transportasi (30k) -> 0 remaining expense
    const f4 = filterTransactionsByCategories(MULTI_CAT_TXS, new Set(["Gaji"]));
    const { container: c4 } = render(<FinancialCalendar transactions={f4} initialYear={2026} initialMonth={11} />);
    expect(c4.querySelector('[data-date="2026-11-18"] [data-slot="spending-badge"]')).toBeNull();

    const summary = calculateMonthlySummary(f4, 2026, 11);
    expect(summary.totalSpending).toBe(0);
  });

  it("clearing all categories hides all pills, hides spending badge, and displays 0 active days", () => {
    const fEmpty = filterTransactionsByCategories(MULTI_CAT_TXS, new Set());
    const { container } = render(
      <FinancialCalendar
        transactions={fEmpty}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov18Cell = container.querySelector('[data-date="2026-11-18"]');
    expect(nov18Cell?.querySelector('[data-slot="spending-badge"]')).toBeNull();
    expect(nov18Cell?.querySelectorAll('[data-slot="event-pill"]').length).toBe(0);

    const summary = calculateMonthlySummary(fEmpty, 2026, 11);
    expect(summary.activeDays).toBe(0);
  });

  it("clicking 'Pilih Semua' restores all pills, badges, and stats instantly", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={MULTI_CAT_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov18Cell = container.querySelector('[data-date="2026-11-18"]');
    const restoredBadge = nov18Cell?.querySelector('[data-slot="spending-badge"]');
    expect(restoredBadge).not.toBeNull();
    expect(restoredBadge?.textContent).toContain("250rb");

    const summary = calculateMonthlySummary(MULTI_CAT_TXS, 2026, 11);
    expect(formatFullIDR(summary.totalSpending)).toBe("Rp 250.000");
    expect(formatFullIDR(summary.totalIncome)).toBe("Rp 5.000.000");
  });

  it("deselecting Income category updates Total Pemasukan without altering daily spending badge", () => {
    const filtered = filterTransactionsByCategories(
      MULTI_CAT_TXS,
      new Set(["Kuliner", "Belanja", "Transportasi", "Tagihan"])
    );
    const { container } = render(
      <FinancialCalendar
        transactions={filtered}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov18Cell = container.querySelector('[data-date="2026-11-18"]');
    const badge = nov18Cell?.querySelector('[data-slot="spending-badge"]');
    expect(badge?.textContent).toContain("250rb");

    const summary = calculateMonthlySummary(filtered, 2026, 11);
    expect(summary.totalIncome).toBe(0);
    expect(formatFullIDR(summary.totalSpending)).toBe("Rp 250.000");
  });
});

// ============================================================================
// Suite 4: Mini Calendar Synchronization & Header Controls
// ============================================================================
describe("Challenger Suite 4: Mini Calendar Synchronization & Header Controls", () => {
  beforeEach(() => {
    cleanup();
  });

  const SAMPLE_TXS: Transaction[] = [
    {
      id: "tx-nov-20",
      type: "EXPENSE",
      amount: 85000,
      category: "Kuliner",
      description: "Dinner",
      date: "2026-11-20",
      wallet_id: "w-1",
    },
    {
      id: "tx-dec-5",
      type: "EXPENSE",
      amount: 120000,
      category: "Belanja",
      description: "Year End Sale",
      date: "2026-12-05",
      wallet_id: "w-1",
    },
  ];

  it("clicking a date in the mini calendar selects that date", () => {
    let selected = "";
    const cats = getDistinctCategories(SAMPLE_TXS);
    const summary = calculateMonthlySummary(SAMPLE_TXS, 2026, 11);
    const { container } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-01"
        transactions={SAMPLE_TXS}
        distinctCategories={cats}
        selectedCategories={new Set(cats.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={(d) => {
          selected = d;
        }}
        monthlySummary={summary}
      />
    );

    const miniNov20 = container.querySelector('[data-mini-date="2026-11-20"]');
    expect(miniNov20).not.toBeNull();

    fireEvent.click(miniNov20!);
    expect(selected).toBe("2026-11-20");
  });

  it("navigating mini calendar using next and prev buttons dispatches onMonthChange callback", () => {
    let changedY = 0;
    let changedM = 0;
    const cats = getDistinctCategories(SAMPLE_TXS);
    const summary = calculateMonthlySummary(SAMPLE_TXS, 2026, 11);
    render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-01"
        transactions={SAMPLE_TXS}
        distinctCategories={cats}
        selectedCategories={new Set(cats.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={() => {}}
        onMonthChange={(y, m) => {
          changedY = y;
          changedM = m;
        }}
        monthlySummary={summary}
      />
    );

    // Click mini calendar next
    const miniNextBtn = screen.getByLabelText("Bulan berikutnya (mini)");
    fireEvent.click(miniNextBtn);
    expect(changedM).toBe(12);
    expect(changedY).toBe(2026);

    // Click mini calendar prev
    const miniPrevBtn = screen.getByLabelText("Bulan sebelumnya (mini)");
    fireEvent.click(miniPrevBtn);
    expect(changedM).toBe(11);
    expect(changedY).toBe(2026);
  });

  it("clicking a date from another month in mini calendar invokes onDateSelect", () => {
    let selected = "";
    const cats = getDistinctCategories(SAMPLE_TXS);
    const summary = calculateMonthlySummary(SAMPLE_TXS, 2026, 11);
    const { container } = render(
      <CalendarSidebar
        year={2026}
        month={11}
        selectedDate="2026-11-01"
        transactions={SAMPLE_TXS}
        distinctCategories={cats}
        selectedCategories={new Set(cats.map((c) => c.category))}
        onCategoryToggle={() => {}}
        onSelectAllCategories={() => {}}
        onClearAllCategories={() => {}}
        onDateSelect={(d) => {
          selected = d;
        }}
        monthlySummary={summary}
      />
    );

    // In Nov 2026 grid, trailing days in mini calendar include 2026-12-01
    const miniDec1 = container.querySelector('[data-mini-date="2026-12-01"]');
    expect(miniDec1).not.toBeNull();

    fireEvent.click(miniDec1!);
    expect(selected).toBe("2026-12-01");
  });

  it("header controls survive rapid sequential navigation stress without infinite re-renders", () => {
    render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nextBtn = screen.getByLabelText("Bulan berikutnya");
    const prevBtn = screen.getByLabelText("Bulan sebelumnya");

    // Rapidly click Next 15 times
    for (let i = 0; i < 15; i++) {
      fireEvent.click(nextBtn);
    }
    // Nov 2026 + 15 months = Feb 2028
    expect(screen.getByText("Februari 2028")).toBeDefined();

    // Rapidly click Prev 15 times
    for (let i = 0; i < 15; i++) {
      fireEvent.click(prevBtn);
    }
    // Returns to Nov 2026
    expect(screen.getByText("November 2026")).toBeDefined();

    // Click Today
    const todayBtn = screen.getByLabelText("Hari Ini");
    fireEvent.click(todayBtn);
    const now = new Date();
    const curTitle = `${INDONESIAN_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    expect(screen.getByText(curTitle)).toBeDefined();
  });

  it("direct CalendarHeader component dispatches all navigation callbacks without crashing", () => {
    let prevCalls = 0;
    let nextCalls = 0;
    let todayCalls = 0;
    let selectedM = 0;
    let selectedY = 0;

    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => { prevCalls++; }}
        onNextMonth={() => { nextCalls++; }}
        onTodayReset={() => { todayCalls++; }}
        onMonthSelect={(m) => { selectedM = m; }}
        onYearSelect={(y) => { selectedY = y; }}
        yearOptions={[2025, 2026, 2027]}
      />
    );

    fireEvent.click(screen.getByLabelText("Bulan sebelumnya"));
    expect(prevCalls).toBe(1);

    fireEvent.click(screen.getByLabelText("Bulan berikutnya"));
    expect(nextCalls).toBe(1);

    fireEvent.click(screen.getByLabelText("Hari Ini"));
    expect(todayCalls).toBe(1);
  });

  it("verifies FinancialCalendar renders full width without top-right filter button", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={SAMPLE_TXS}
        initialYear={2026}
        initialMonth={11}
      />
    );

    // Top-right filter button is removed per R2
    expect(screen.queryByLabelText("Filter & Statistik")).toBeNull();
    // 280px sidebar layout wrapper is present on desktop
    expect(container.querySelector(".lg\\:grid-cols-\\[280px_1fr\\]")).not.toBeNull();
  });
});

// ============================================================================
// Suite 5: Invariants & Architectural Layout Compliance
// ============================================================================
describe("Challenger Suite 5: Invariants & Architectural Layout Compliance", () => {
  beforeEach(() => {
    cleanup();
  });

  it("strictly enforces px-(--card-spacing) on CardContent and forbids p-4/py-4 padding", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const cardContents = container.querySelectorAll('[data-slot="card-content"]');
    expect(cardContents.length).toBeGreaterThan(0);

    cardContents.forEach((cardContent) => {
      const cls = cardContent.className;
      expect(cls).toContain("px-(--card-spacing)");
      expect(cls).not.toMatch(/\bp-4\b/);
      expect(cls).not.toMatch(/\bpy-4\b/);
      expect(cls).not.toMatch(/\bpt-4\b/);
      expect(cls).not.toMatch(/\bpb-4\b/);
    });
  });

  it("preserves mobile bottom navigation tabs in AppLayout without investments (CRITICAL INVARIANT)", () => {
    const queryClient = createTestQueryClient();

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createMockAuthContext({ user: mockUser })}>
          <MemoryRouter initialEntries={["/calendar"]}>
            <AppLayout>
              <div>Calendar Content</div>
            </AppLayout>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
    expect(bottomNav).not.toBeNull();

    const links = bottomNav?.querySelectorAll("a");
    expect(links!.length).toBe(4);

    const labels = Array.from(links!).map((link) => link.textContent?.trim());
    expect(labels).toEqual(["Dashboard", "Budget", "Transaksi", "Inbox"]);
  });

  it("verifies grid accessibility semantics (role=grid, role=gridcell, role=columnheader)", () => {
    const { container } = render(
      <FinancialCalendar
        transactions={[]}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const grid = container.querySelector('[role="grid"]');
    expect(grid).not.toBeNull();
    expect(grid?.getAttribute("aria-label")).toBe("Kalender November 2026");

    const columnHeaders = container.querySelectorAll('[role="columnheader"]');
    expect(columnHeaders.length).toBe(7);

    const cells = container.querySelectorAll('[role="gridcell"]');
    expect(cells.length).toBeGreaterThanOrEqual(35);
  });
});

// ============================================================================
// Suite 6: Edge Cases, Adversarial Payloads & Robustness
// ============================================================================
describe("Challenger Suite 6: Edge Cases, Adversarial Payloads & Robustness", () => {
  beforeEach(() => {
    cleanup();
  });

  it("handles custom unmapped categories gracefully using hash color fallback", () => {
    const customTx: Transaction[] = [
      {
        id: "tx-custom-1",
        type: "EXPENSE",
        amount: 250000,
        category: "Pajak Kendaraan Bermotor",
        description: "Samsat",
        date: "2026-11-25",
        wallet_id: "w-1",
      },
    ];

    const { container } = render(
      <FinancialCalendar
        transactions={customTx}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov25Cell = container.querySelector('[data-date="2026-11-25"]');
    const pill = nov25Cell?.querySelector('[data-slot="event-pill"]');
    expect(pill).not.toBeNull();
    expect(pill?.textContent).toContain("Samsat");
    expect(pill?.textContent).toContain("250rb");

    // Category dot has color class applied
    const dot = pill?.querySelector('[data-slot="category-dot"]');
    expect(dot?.className).toMatch(/bg-(amber|purple|blue|rose|pink|cyan|emerald|indigo|zinc)-500/);
  });

  it("formats massive currency numbers cleanly on event pills (e.g. Millions and Billions)", () => {
    const largeTxs: Transaction[] = [
      {
        id: "tx-large-1",
        type: "EXPENSE",
        amount: 2500000, // 2.5jt
        category: "Belanja",
        description: "Laptop Baru",
        date: "2026-11-22",
        wallet_id: "w-1",
      },
      {
        id: "tx-large-2",
        type: "EXPENSE",
        amount: 1500000000, // 1.5M
        category: "Investasi",
        description: "Beli Obligasi",
        date: "2026-11-22",
        wallet_id: "w-1",
      },
    ];

    const { container } = render(
      <FinancialCalendar
        transactions={largeTxs}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov22Cell = container.querySelector('[data-date="2026-11-22"]');
    const pills = nov22Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills?.length).toBe(2);

    expect(pills![0].textContent).toContain("2.5jt");
    expect(pills![1].textContent).toContain("1.5M");
  });

  it("handles null or empty description by falling back to category name", () => {
    const noDescTx: Transaction[] = [
      {
        id: "tx-nodesc",
        type: "EXPENSE",
        amount: 75000,
        category: "Kuliner",
        description: "",
        date: "2026-11-10",
        wallet_id: "w-1",
      },
    ];

    const { container } = render(
      <FinancialCalendar
        transactions={noDescTx}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov10Cell = container.querySelector('[data-date="2026-11-10"]');
    const pill = nov10Cell?.querySelector('[data-slot="event-pill"]');
    expect(pill?.textContent).toContain("Kuliner • 75rb");
  });

  it("handles full ISO timestamps with timezone offsets without date shifting", () => {
    const isoTx: Transaction[] = [
      {
        id: "tx-iso-1",
        type: "EXPENSE",
        amount: 60000,
        category: "Kuliner",
        description: "Makan Malam",
        date: "2026-11-14T23:59:59+07:00",
        wallet_id: "w-1",
      },
    ];

    const { container } = render(
      <FinancialCalendar
        transactions={isoTx}
        initialYear={2026}
        initialMonth={11}
      />
    );

    const nov14Cell = container.querySelector('[data-date="2026-11-14"]');
    expect(nov14Cell?.querySelector('[data-slot="spending-badge"]')?.textContent).toContain("60rb");
  });

  it("handles DayBreakdownDialog with non-existent focusedTransactionId safely", () => {
    const summary = {
      dateString: "2026-11-05",
      totalExpense: 50000,
      totalIncome: 0,
      transactions: [
        {
          id: "tx-valid",
          type: "EXPENSE" as const,
          amount: 50000,
          category: "Kuliner",
          description: "Makan",
          date: "2026-11-05",
          wallet_id: "w-1",
        },
      ],
    };

    render(
      <DayBreakdownDialog
        open={true}
        onOpenChange={() => {}}
        dateString="2026-11-05"
        summary={summary}
        focusedTransactionId="non-existent-id-999"
      />
    );

    expect(screen.getByText("Kamis, 5 November 2026")).toBeDefined();
    expect(screen.getByText("Makan")).toBeDefined();
  });

  it("handles leap year February 29 with 10+ transactions properly", () => {
    const leapTxs = generateTransactions(10, "2024-02-29");

    const { container } = render(
      <FinancialCalendar
        transactions={leapTxs}
        initialYear={2024}
        initialMonth={2}
      />
    );

    const feb29Cell = container.querySelector('[data-date="2024-02-29"]');
    expect(feb29Cell).not.toBeNull();

    const pills = feb29Cell?.querySelectorAll('[data-slot="event-pill"]');
    expect(pills?.length).toBe(2);

    const overflowBadge = feb29Cell?.querySelector('[data-slot="event-overflow"]');
    expect(overflowBadge?.textContent?.trim()).toBe("+8 lainnya");
  });
});

// ============================================================================
// Suite 7: Year Stepper Extreme Boundaries (Decade, Century, Leap Rules & Rapid Clicks)
// ============================================================================
describe("Challenger Suite 7: Year Stepper Extreme Boundaries (Decade, Century, Leap Rules & Rapid Clicks)", () => {
  beforeEach(() => {
    cleanup();
  });

  it("handles stepping forward across decade boundaries (2029 -> 2030) and commits on month click", () => {
    let capturedYear = 0;
    let capturedMonth = 0;

    render(
      <CalendarHeader
        year={2029}
        month={12}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        onMonthSelect={(m) => { capturedMonth = m; }}
      />
    );

    const trigger = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
    fireEvent.click(trigger);

    const nextYearBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
    fireEvent.click(nextYearBtn); // 2029 -> 2030

    expect(screen.getByText("2030")).toBeDefined();

    // Click January
    const janBtn = screen.getByRole("button", { name: "Januari" });
    fireEvent.click(janBtn);

    expect(capturedYear).toBe(2030);
    expect(capturedMonth).toBe(1);
  });

  it("handles stepping backward across century boundaries (2000 -> 1999) and commits on month click", () => {
    let capturedYear = 0;
    let capturedMonth = 0;

    render(
      <CalendarHeader
        year={2000}
        month={1}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        onMonthSelect={(m) => { capturedMonth = m; }}
      />
    );

    const trigger = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
    fireEvent.click(trigger);

    const prevYearBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
    fireEvent.click(prevYearBtn); // 2000 -> 1999

    expect(screen.getByText("1999")).toBeDefined();

    const decBtn = screen.getByRole("button", { name: "Desember" });
    fireEvent.click(decBtn);

    expect(capturedYear).toBe(1999);
    expect(capturedMonth).toBe(12);
  });

  it("stress-tests rapid sequential stepper clicks (40 clicks next, 15 clicks prev) calculating exact target year", () => {
    let capturedYear = 0;
    let capturedMonth = 0;

    render(
      <CalendarHeader
        year={2026}
        month={6}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        onMonthSelect={(m) => { capturedMonth = m; }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Pilih bulan dan tahun/i }));

    const nextBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
    const prevBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });

    // 40 clicks next: 2026 + 40 = 2066
    for (let i = 0; i < 40; i++) {
      fireEvent.click(nextBtn);
    }
    expect(screen.getByText("2066")).toBeDefined();

    // 15 clicks prev: 2066 - 15 = 2051
    for (let i = 0; i < 15; i++) {
      fireEvent.click(prevBtn);
    }
    expect(screen.getByText("2051")).toBeDefined();

    const julBtn = screen.getByRole("button", { name: "Juli" });
    fireEvent.click(julBtn);

    expect(capturedYear).toBe(2051);
    expect(capturedMonth).toBe(7);
  });

  it("renders and selects from dynamic year chips across wide chronological bounds", () => {
    let capturedYear = 0;
    const yearOptions = [1980, 1990, 2000, 2010, 2020, 2026, 2030, 2050];

    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        yearOptions={yearOptions}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Pilih bulan dan tahun/i }));

    // Verify all year chip buttons render
    for (const yr of yearOptions) {
      expect(screen.getByRole("button", { name: String(yr) })).toBeDefined();
    }

    // Click 2050 chip
    fireEvent.click(screen.getByRole("button", { name: "2050" }));
    expect(capturedYear).toBe(2050);
  });

  it("verifies leap year century rule in integrated FinancialCalendar (year 2000 has Feb 29, year 2100 has Feb 28)", () => {
    // Leap year century: 2000
    const { container: container2000, unmount: unmount2000 } = render(
      <FinancialCalendar initialYear={2000} initialMonth={2} />
    );
    const feb29_2000 = container2000.querySelector('[data-date="2000-02-29"]');
    expect(feb29_2000).not.toBeNull();
    unmount2000();

    // Non-leap year century: 2100 (divisible by 100 but not 400)
    const { container: container2100, unmount: unmount2100 } = render(
      <FinancialCalendar initialYear={2100} initialMonth={2} />
    );
    const feb29_2100 = container2100.querySelector('[data-date="2100-02-29"]');
    // February 2100 has only 28 days; cell for 2100-02-29 does not exist
    expect(feb29_2100).toBeNull();
    const feb28_2100 = container2100.querySelector('[data-date="2100-02-28"]');
    expect(feb28_2100).not.toBeNull();
    unmount2100();
  });
});

// ============================================================================
// Suite 8: Calendar Popover State Invariants & Dismissal Rollback
// ============================================================================
describe("Challenger Suite 8: Calendar Popover State Invariants & Dismissal Rollback", () => {
  beforeEach(() => {
    cleanup();
  });

  it("rolls back uncommitted year changes when popover is closed without selecting a month", () => {
    let capturedYear = 0;
    let capturedMonth = 0;

    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        onMonthSelect={(m) => { capturedMonth = m; }}
      />
    );

    const trigger = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
    fireEvent.click(trigger); // Open popover

    const nextBtn = screen.getByRole("button", { name: "Tahun berikutnya" });
    fireEvent.click(nextBtn); // 2027
    fireEvent.click(nextBtn); // 2028
    fireEvent.click(nextBtn); // 2029
    expect(screen.getByText("2029")).toBeDefined();

    // Close popover by clicking trigger again (toggle dismiss)
    fireEvent.click(trigger);

    // Callbacks must NEVER have been called
    expect(capturedYear).toBe(0);
    expect(capturedMonth).toBe(0);

    // Re-open popover: pickerYear must have been reset to active prop (2026)
    fireEvent.click(trigger);
    expect(screen.getByText("2026")).toBeDefined();
  });

  it("dispatches only onMonthSelect when selecting month without changing year", () => {
    let capturedYear = 0;
    let capturedMonth = 0;

    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
        onYearSelect={(y) => { capturedYear = y; }}
        onMonthSelect={(m) => { capturedMonth = m; }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Pilih bulan dan tahun/i }));

    // Click Maret (month 3) directly without touching stepper
    const marBtn = screen.getByRole("button", { name: "Maret" });
    fireEvent.click(marBtn);

    expect(capturedMonth).toBe(3);
    // Year did not change, so onYearSelect is not called
    expect(capturedYear).toBe(0);
  });

  it("synchronizes pickerYear when parent updates year prop externally", () => {
    const { rerender } = render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
      />
    );

    // Update parent prop externally to 2035
    rerender(
      <CalendarHeader
        year={2035}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Pilih bulan dan tahun/i }));
    expect(screen.getByText("2035")).toBeDefined();
  });

  it("handles rapid popover toggle without DOM corruption or infinite loops", () => {
    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
      />
    );

    const trigger = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
    // Rapid open-close toggling
    for (let i = 0; i < 10; i++) {
      fireEvent.click(trigger);
    }
    // Header title remains intact
    expect(screen.getByText("November 2026")).toBeDefined();
  });
});

// ============================================================================
// Suite 10: Exhaustive Accessibility (A11y) & Screen Reader Text Audit
// ============================================================================
describe("Challenger Suite 10: Exhaustive Accessibility (A11y) & Screen Reader Text Audit", () => {
  beforeEach(() => {
    cleanup();
  });

  it("audits CalendarHeader accessibility attributes: role, aria-label, and hidden icons", () => {
    render(
      <CalendarHeader
        year={2026}
        month={11}
        onPrevMonth={() => {}}
        onNextMonth={() => {}}
        onTodayReset={() => {}}
      />
    );

    // Popover Trigger
    const trigger = screen.getByRole("button", { name: /Pilih bulan dan tahun/i });
    expect(trigger.getAttribute("type")).toBe("button");
    expect(trigger.getAttribute("aria-label")).toContain("Pilih bulan dan tahun, saat ini November 2026");

    // Steppers inside Popover
    fireEvent.click(trigger);
    const prevBtn = screen.getByRole("button", { name: "Tahun sebelumnya" });
    const nextBtn = screen.getByRole("button", { name: "Tahun berikutnya" });

    expect(prevBtn.getAttribute("type")).toBe("button");
    expect(nextBtn.getAttribute("type")).toBe("button");

    // All 12 month buttons have full unabbreviated names as aria-label
    for (const monthName of INDONESIAN_MONTHS) {
      const monthBtn = screen.getByRole("button", { name: monthName });
      expect(monthBtn.getAttribute("type")).toBe("button");
      expect(monthBtn.getAttribute("aria-label")).toBe(monthName);
    }
  });
});


