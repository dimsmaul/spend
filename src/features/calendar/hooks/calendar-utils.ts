import type { Transaction } from "@/types";
import { baseAmount } from "@/features/currency/money";

export interface CalendarCell {
  date: Date;
  dateString: string; // YYYY-MM-DD
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export interface DayTransactionSummary {
  dateString: string;
  totalExpense: number;
  totalIncome: number;
  transactions: Transaction[];
}

export interface MonthlyCalendarSummary {
  totalSpending: number;
  totalIncome: number;
  activeDays: number;
  averageDaily: number;
}

export const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const INDONESIAN_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const WEEKDAY_HEADERS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;

/**
 * Generates 35 or 42 grid cells starting on Sunday (Sunday-first weekday order) using local dates.
 * Month is 1-indexed (1 = January, 12 = December).
 */
export function getCalendarMonthGrid(year: number, month: number): CalendarCell[] {
  // Normalize year and month
  const targetYear = Math.trunc(year);
  const targetMonth = Math.trunc(month);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

  // First day of target month (local)
  const firstDay = new Date(targetYear, targetMonth - 1, 1);
  // Total days in target month
  const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();

  // Day of week for 1st day: 0 = Sun, 1 = Mon, ..., 6 = Sat
  // Sunday-first: Sunday is column 0, Monday is column 1, ..., Saturday is column 6
  const leadingDaysCount = firstDay.getDay();

  // Previous month last day
  const prevMonthLastDay = new Date(targetYear, targetMonth - 1, 0).getDate();

  const cells: CalendarCell[] = [];

  // 1. Leading days from previous month
  for (let i = leadingDaysCount - 1; i >= 0; i--) {
    const day = prevMonthLastDay - i;
    const date = new Date(targetYear, targetMonth - 2, day);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}`;

    cells.push({
      date,
      dateString,
      dayNumber: day,
      isCurrentMonth: false,
      isToday: dateString === todayStr,
    });
  }

  // 2. Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(targetYear, targetMonth - 1, day);
    const dateString = `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    cells.push({
      date,
      dateString,
      dayNumber: day,
      isCurrentMonth: true,
      isToday: dateString === todayStr,
    });
  }

  // 3. Trailing days to fill 35 or 42 grid cells
  const totalCount = cells.length <= 35 ? 35 : 42;
  const trailingDaysCount = totalCount - cells.length;

  for (let day = 1; day <= trailingDaysCount; day++) {
    const date = new Date(targetYear, targetMonth, day);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}`;

    cells.push({
      date,
      dateString,
      dayNumber: day,
      isCurrentMonth: false,
      isToday: dateString === todayStr,
    });
  }

  return cells;
}

/**
 * Aggregates only `type === 'EXPENSE'` transactions per `YYYY-MM-DD` date key.
 */
export function calculateDailySpending(transactions: Transaction[]): Map<string, number> {
  const spendingMap = new Map<string, number>();

  if (!Array.isArray(transactions)) {
    return spendingMap;
  }

  for (const tx of transactions) {
    if (tx.type === "EXPENSE" && tx.date) {
      const dateKey = tx.date.split("T")[0];
      const amount = Math.max(0, Number(baseAmount(tx)) || 0);
      const current = spendingMap.get(dateKey) || 0;
      spendingMap.set(dateKey, current + amount);
    }
  }

  return spendingMap;
}

/**
 * Groups all transactions by `YYYY-MM-DD` date string.
 */
export function groupTransactionsByDate(transactions: Transaction[]): Map<string, Transaction[]> {
  const grouped = new Map<string, Transaction[]>();

  if (!Array.isArray(transactions)) {
    return grouped;
  }

  for (const tx of transactions) {
    if (tx.date) {
      const dateKey = tx.date.split("T")[0];
      const list = grouped.get(dateKey) || [];
      list.push(tx);
      grouped.set(dateKey, list);
    }
  }

  return grouped;
}

/**
 * Builds summary of transactions for a specific day.
 */
export function getDayTransactionSummary(
  dateString: string,
  transactions: Transaction[]
): DayTransactionSummary {
  const dayKey = dateString.split("T")[0];
  const dayTxList = (transactions || []).filter((tx) => tx.date && tx.date.split("T")[0] === dayKey);

  let totalExpense = 0;
  let totalIncome = 0;

  for (const tx of dayTxList) {
    const amt = Math.max(0, Number(baseAmount(tx)) || 0);
    if (tx.type === "EXPENSE") {
      totalExpense += amt;
    } else if (tx.type === "INCOME") {
      totalIncome += amt;
    }
  }

  return {
    dateString: dayKey,
    totalExpense,
    totalIncome,
    transactions: dayTxList,
  };
}

/**
 * Calculates monthly summary stats (Total Spending, Active Days, Daily Average).
 */
export function calculateMonthlySummary(
  transactions: Transaction[],
  year: number,
  month: number
): MonthlyCalendarSummary {
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const dailySpending = new Map<string, number>();
  let totalIncome = 0;

  for (const tx of transactions || []) {
    if (!tx.date) continue;
    const dateKey = tx.date.split("T")[0];
    if (dateKey.startsWith(monthPrefix)) {
      const amt = Math.max(0, Number(baseAmount(tx)) || 0);
      if (tx.type === "EXPENSE") {
        dailySpending.set(dateKey, (dailySpending.get(dateKey) || 0) + amt);
      } else if (tx.type === "INCOME") {
        totalIncome += amt;
      }
    }
  }

  let totalSpending = 0;
  let activeDays = 0;

  for (const [, amount] of dailySpending.entries()) {
    if (amount > 0) {
      totalSpending += amount;
      activeDays++;
    }
  }

  const averageDaily = activeDays > 0 ? Math.round(totalSpending / activeDays) : 0;

  return {
    totalSpending,
    totalIncome,
    activeDays,
    averageDaily,
  };
}

/**
 * Compact currency formatting for mobile calendar cells (e.g. 65rb, 1.5jt, 2.5M).
 */
export function formatCompactIDR(amount: number): string {
  const num = Math.round(Number(amount) || 0);
  if (num <= 0) return "0";

  if (num >= 1_000_000_000) {
    const val = num / 1_000_000_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, "");
    return `${formatted}M`;
  }

  if (num >= 1_000_000) {
    const val = num / 1_000_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, "");
    return `${formatted}jt`;
  }

  if (num >= 1_000) {
    return `${Math.round(num / 1_000)}rb`;
  }

  return String(num);
}

/**
 * Standard Indonesian Rupiah formatting (e.g. Rp 65.000).
 */
export function formatFullIDR(amount: number): string {
  const num = Math.round(Number(amount) || 0);
  return `Rp ${num.toLocaleString("id-ID")}`;
}

/**
 * Formats a YYYY-MM-DD date string to Indonesian long format (e.g. "Minggu, 8 November 2026").
 */
export function formatIndonesianDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("T")[0].split("-").map(Number);
  if (parts.length < 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return dateStr;
  }

  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  const dayName = INDONESIAN_DAYS[date.getDay()];
  const monthName = INDONESIAN_MONTHS[month - 1] || "";

  return `${dayName}, ${day} ${monthName} ${year}`;
}

type TFn = (key: string, params?: Record<string, string | number>) => string;

/** Localized month names (index 0 = January) via i18n keys calendar.month1..12. */
export function getMonthNames(t: TFn): string[] {
  return Array.from({ length: 12 }, (_, i) => t(`calendar.month${i + 1}`));
}

/** Localized short weekday headers, Sunday-first, via calendar.wdShort0..6. */
export function getWeekdayHeaders(t: TFn): string[] {
  return Array.from({ length: 7 }, (_, i) => t(`calendar.wdShort${i}`));
}

/** Localized long date, e.g. "Minggu, 8 November 2026" / "Sunday, 8 November 2026". */
export function formatLongDate(dateStr: string, t: TFn): string {
  if (!dateStr) return "";
  const parts = dateStr.split("T")[0].split("-").map(Number);
  if (parts.length < 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return dateStr;
  }
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  const monthName = month >= 1 && month <= 12 ? t(`calendar.month${month}`) : "";
  return `${t(`calendar.day${date.getDay()}`)}, ${day} ${monthName} ${year}`;
}

/** Locale-aware compact amount (65rb/1.5jt/2.5M in id; 65K/1.5M/2.5B in en). */
export function formatCompactAmount(amount: number, t: TFn): string {
  const num = Math.round(Number(amount) || 0);
  if (num <= 0) return "0";
  const fmt = (v: number) => (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, ""));
  if (num >= 1_000_000_000) return `${fmt(num / 1_000_000_000)}${t("calendar.unitBillion")}`;
  if (num >= 1_000_000) return `${fmt(num / 1_000_000)}${t("calendar.unitMillion")}`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}${t("calendar.unitThousand")}`;
  return String(num);
}

export interface CategoryColorTheme {
  name: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
  badgeClass: string;
}

export const CATEGORY_COLOR_THEMES: Record<string, CategoryColorTheme> = {
  Kuliner: {
    name: "Kuliner",
    bg: "bg-amber-500/10 dark:bg-amber-500/20",
    text: "text-amber-800 dark:text-amber-300",
    border: "border-amber-500/30",
    dot: "bg-amber-500",
    badgeClass: "bg-amber-500/10 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border-amber-500/30",
  },
  Belanja: {
    name: "Belanja",
    bg: "bg-purple-500/10 dark:bg-purple-500/20",
    text: "text-purple-800 dark:text-purple-300",
    border: "border-purple-500/30",
    dot: "bg-purple-500",
    badgeClass: "bg-purple-500/10 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300 border-purple-500/30",
  },
  Transportasi: {
    name: "Transportasi",
    bg: "bg-blue-500/10 dark:bg-blue-500/20",
    text: "text-blue-800 dark:text-blue-300",
    border: "border-blue-500/30",
    dot: "bg-blue-500",
    badgeClass: "bg-blue-500/10 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300 border-blue-500/30",
  },
  Tagihan: {
    name: "Tagihan",
    bg: "bg-rose-500/10 dark:bg-rose-500/20",
    text: "text-rose-800 dark:text-rose-300",
    border: "border-rose-500/30",
    dot: "bg-rose-500",
    badgeClass: "bg-rose-500/10 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 border-rose-500/30",
  },
  Hiburan: {
    name: "Hiburan",
    bg: "bg-pink-500/10 dark:bg-pink-500/20",
    text: "text-pink-800 dark:text-pink-300",
    border: "border-pink-500/30",
    dot: "bg-pink-500",
    badgeClass: "bg-pink-500/10 text-pink-800 dark:bg-pink-500/20 dark:text-pink-300 border-pink-500/30",
  },
  Kesehatan: {
    name: "Kesehatan",
    bg: "bg-cyan-500/10 dark:bg-cyan-500/20",
    text: "text-cyan-800 dark:text-cyan-300",
    border: "border-cyan-500/30",
    dot: "bg-cyan-500",
    badgeClass: "bg-cyan-500/10 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300 border-cyan-500/30",
  },
  Gaji: {
    name: "Gaji",
    bg: "bg-emerald-500/10 dark:bg-emerald-500/20",
    text: "text-emerald-800 dark:text-emerald-300",
    border: "border-emerald-500/30",
    dot: "bg-emerald-500",
    badgeClass: "bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-500/30",
  },
  Investasi: {
    name: "Investasi",
    bg: "bg-indigo-500/10 dark:bg-indigo-500/20",
    text: "text-indigo-800 dark:text-indigo-300",
    border: "border-indigo-500/30",
    dot: "bg-indigo-500",
    badgeClass: "bg-indigo-500/10 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300 border-indigo-500/30",
  },
  Transfer: {
    name: "Transfer",
    bg: "bg-zinc-500/10 dark:bg-zinc-500/20",
    text: "text-zinc-800 dark:text-zinc-300",
    border: "border-zinc-500/30",
    dot: "bg-zinc-500",
    badgeClass: "bg-zinc-500/10 text-zinc-800 dark:bg-zinc-500/20 dark:text-zinc-300 border-zinc-500/30",
  },
};

const FALLBACK_PALETTES: CategoryColorTheme[] = [
  CATEGORY_COLOR_THEMES.Kuliner,
  CATEGORY_COLOR_THEMES.Belanja,
  CATEGORY_COLOR_THEMES.Transportasi,
  CATEGORY_COLOR_THEMES.Tagihan,
  CATEGORY_COLOR_THEMES.Hiburan,
  CATEGORY_COLOR_THEMES.Kesehatan,
  CATEGORY_COLOR_THEMES.Investasi,
  CATEGORY_COLOR_THEMES.Gaji,
];

/**
 * Resolves consistent color theme for a category.
 */
export function getCategoryColorTheme(category: string): CategoryColorTheme {
  const normalized = (category || "").trim().toLowerCase();

  if (
    normalized.includes("makan") ||
    normalized.includes("kuliner") ||
    normalized.includes("food") ||
    normalized.includes("kopi")
  ) {
    return CATEGORY_COLOR_THEMES.Kuliner;
  }
  if (
    normalized.includes("belanja") ||
    normalized.includes("supermarket") ||
    normalized.includes("pasar") ||
    normalized.includes("groceries")
  ) {
    return CATEGORY_COLOR_THEMES.Belanja;
  }
  if (
    normalized.includes("transport") ||
    normalized.includes("bensin") ||
    normalized.includes("ojek") ||
    normalized.includes("tiket")
  ) {
    return CATEGORY_COLOR_THEMES.Transportasi;
  }
  if (
    normalized.includes("tagihan") ||
    normalized.includes("listrik") ||
    normalized.includes("pulsa") ||
    normalized.includes("air") ||
    normalized.includes("utilitas")
  ) {
    return CATEGORY_COLOR_THEMES.Tagihan;
  }
  if (
    normalized.includes("hiburan") ||
    normalized.includes("entertainment") ||
    normalized.includes("hobi") ||
    normalized.includes("nonton")
  ) {
    return CATEGORY_COLOR_THEMES.Hiburan;
  }
  if (
    normalized.includes("kesehatan") ||
    normalized.includes("medis") ||
    normalized.includes("dokter") ||
    normalized.includes("obat")
  ) {
    return CATEGORY_COLOR_THEMES.Kesehatan;
  }
  if (
    normalized.includes("gaji") ||
    normalized.includes("income") ||
    normalized.includes("pemasukan") ||
    normalized.includes("salary") ||
    normalized.includes("bonus")
  ) {
    return CATEGORY_COLOR_THEMES.Gaji;
  }
  if (
    normalized.includes("investasi") ||
    normalized.includes("saham") ||
    normalized.includes("reksadana") ||
    normalized.includes("crypto")
  ) {
    return CATEGORY_COLOR_THEMES.Investasi;
  }
  if (normalized.includes("transfer") || normalized.includes("pindah")) {
    return CATEGORY_COLOR_THEMES.Transfer;
  }

  // Deterministic fallback via hash
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % FALLBACK_PALETTES.length;
  return FALLBACK_PALETTES[idx];
}

// Aliases for compatibility
export const getCategoryColorStyle = getCategoryColorTheme;
export const getCategoryColor = getCategoryColorTheme;

export interface DistinctCategory {
  category: string;
  count: number;
  totalAmount: number;
  color: CategoryColorTheme;
}

/**
 * Extracts distinct categories from transactions with counts, total amounts, and color themes.
 */
export function getDistinctCategories(transactions: Transaction[]): DistinctCategory[] {
  const map = new Map<string, { count: number; totalAmount: number }>();
  for (const tx of transactions || []) {
    const cat = (tx.category && tx.category.trim()) || "Lainnya";
    const existing = map.get(cat) || { count: 0, totalAmount: 0 };
    existing.count++;
    existing.totalAmount += Math.max(0, Number(baseAmount(tx)) || 0);
    map.set(cat, existing);
  }

  const result: DistinctCategory[] = [];
  for (const [category, data] of map.entries()) {
    result.push({
      category,
      count: data.count,
      totalAmount: data.totalAmount,
      color: getCategoryColorTheme(category),
    });
  }

  return result.sort((a, b) => a.category.localeCompare(b.category));
}

/**
 * Filters transactions by selected categories.
 * If selectedCategories is undefined or null, returns all transactions.
 * If selectedCategories is an empty Set or array, returns an empty array.
 */
export function filterTransactionsByCategories(
  transactions: Transaction[],
  selectedCategories?: Set<string> | string[]
): Transaction[] {
  if (selectedCategories === undefined || selectedCategories === null) {
    return transactions || [];
  }
  const categorySet =
    selectedCategories instanceof Set
      ? selectedCategories
      : new Set(selectedCategories);

  if (categorySet.size === 0) {
    return [];
  }

  return (transactions || []).filter((tx) => {
    const cat = (tx.category && tx.category.trim()) || "Lainnya";
    return categorySet.has(cat);
  });
}

export const filterTransactionsByCategory = filterTransactionsByCategories;

/**
 * Formats a transaction into a compact label for date cell pills.
 * E.g. "Makan Siang Soto Ayam • 65rb"
 */
export function formatTransactionCompact(tx: Transaction): string {
  const label = tx.description?.trim() || tx.category || "Transaksi";
  const compactAmt = formatCompactIDR(baseAmount(tx));
  return `${label} • ${compactAmt}`;
}

