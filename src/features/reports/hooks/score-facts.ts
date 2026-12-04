// The figures a month is rated on, calculated here so the AI never has to add anything up.
import type { Budget } from "@/features/budgets/types";
import { addMonths, periodEnd, periodOf } from "@/features/cutoff/query/cutoff-math";
import type { CutoffConfig } from "@/features/cutoff/types";
import type { Debt } from "@/features/debts/types";
import type { Transaction, Wallet } from "@/types";
import { baseAmount } from "@/features/currency/money";
import { expensesBy, lastPeriods, monthlyFlow } from "./report-series";

/**
 * The newest month whose score is out. It comes out on the month's last day, which is the day
 * before the next cut-off (payday).
 */
export const releasedPeriod = (current: string, cutoff: CutoffConfig, today: string) =>
  today >= periodEnd(current, cutoff) ? current : addMonths(current, -1);

/** How many released months are filled in when they have no score yet. */
export const BACKFILL_MONTHS = 3;

/** The recent released months that have transactions but no score, oldest first. */
export const unratedPeriods = (due: string, cutoff: CutoffConfig, transactions: Transaction[], rated: string[]) => {
  const used = new Set(transactions.map((tx) => periodOf(tx.date.slice(0, 10), cutoff)));
  return lastPeriods(due, BACKFILL_MONTHS).filter((period) => used.has(period) && !rated.includes(period));
};

interface ScoreInput {
  transactions: Transaction[];
  /** Balances already in the base currency. */
  wallets: Wallet[];
  budgets: Budget[];
  debts: Debt[];
  /** The base currency every figure is in. */
  currency?: string;
}

/** Null when the month has nothing to rate. Names of people and account numbers are left out. */
export function scoreFacts(period: string, cutoff: CutoffConfig, input: ScoreInput) {
  const end = periodEnd(period, cutoff);
  const inMonth = input.transactions.filter((tx) => periodOf(tx.date.slice(0, 10), cutoff) === period);
  if (inMonth.length === 0) return null;

  const [month] = monthlyFlow(inMonth, [period], cutoff);
  // Average of the months with spending among the last three, so a new user is not averaged with zeros.
  const spent = monthlyFlow(input.transactions, lastPeriods(period, 3), cutoff)
    .map((row) => row.expense)
    .filter((expense) => expense > 0);
  const averageExpense = spent.length ? Math.round(spent.reduce((a, b) => a + b, 0) / spent.length) : 0;

  // Balances are only known for now, so later income and spending are taken back out. Without this
  // a score made after payday would count the new salary.
  const later = input.transactions
    .filter((tx) => tx.date.slice(0, 10) > end)
    .reduce((sum, tx) => sum + (tx.type === "INCOME" ? baseAmount(tx) : tx.type === "EXPENSE" ? -baseAmount(tx) : 0), 0);
  const balance = input.wallets.reduce((sum, wallet) => sum + wallet.balance, 0) - later;

  return {
    period,
    currency: input.currency ?? "IDR",
    income: month.income,
    expense: month.expense,
    net: month.net,
    savingsRatePercent: month.income > 0 ? Math.round((month.net / month.income) * 100) : null,
    topExpenseCategories: expensesBy(inMonth, (tx) => tx.category).slice(0, 5),
    averageMonthlyExpense: averageExpense,
    balanceAtMonthEnd: balance,
    emergencyFundMonths: averageExpense > 0 ? Math.round((balance / averageExpense) * 10) / 10 : null,
    budgets: input.budgets.map((b) => ({ name: b.category, limit: b.target_amount, spent: b.spent_amount })),
    overspentBudgets: input.budgets.filter((b) => b.spent_amount > b.target_amount).length,
    // Only today's figure is known for debts.
    debtOwedNow: input.debts
      .filter((d) => d.type === "PAYABLE" && d.status !== "PAID")
      .reduce((sum, d) => sum + d.remaining_amount, 0),
  };
}
