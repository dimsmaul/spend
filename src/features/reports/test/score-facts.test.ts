import { describe, expect, test } from "bun:test";
import type { CutoffConfig } from "@/features/cutoff/types";
import type { Transaction, Wallet } from "@/types";
import { releasedPeriod, scoreFacts, unratedPeriods } from "../hooks/score-facts";

/** Payday on the 25th: budget month 2026-11 runs from 25 October to 24 November. */
const cutoff: CutoffConfig = { mode: "FIXED_DAY", day: 25, starts: {} };
const tx = (date: string, type: string, amount: number) =>
  ({ date, type, amount, category: "Makan" }) as Transaction;

describe("monthly score figures", () => {
  test("comes out the day before payday, not earlier", () => {
    expect(releasedPeriod("2026-11", cutoff, "2026-11-23")).toBe("2026-10");
    expect(releasedPeriod("2026-11", cutoff, "2026-11-24")).toBe("2026-11");
  });

  test("fills in September to November, skipping rated and empty months", () => {
    const transactions = ["2026-08-30", "2026-09-30", "2026-11-01"].map((date) => tx(date, "EXPENSE", 1));
    // With the cut-off on the 25th these fall in 2026-09, 2026-10 and 2026-11.
    expect(unratedPeriods("2026-11", cutoff, transactions, [])).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(unratedPeriods("2026-11", cutoff, transactions, ["2026-10"])).toEqual(["2026-09", "2026-11"]);
    expect(unratedPeriods("2026-11", cutoff, transactions.slice(2), [])).toEqual(["2026-11"]);
  });

  test("takes the new salary back out of the balance", () => {
    const facts = scoreFacts("2026-11", cutoff, {
      transactions: [
        tx("2026-10-25", "INCOME", 1000),
        tx("2026-11-01", "EXPENSE", 400),
        tx("2026-11-25", "INCOME", 1000),
      ],
      wallets: [{ balance: 1800 } as Wallet],
      budgets: [],
      debts: [],
    })!;
    expect(facts.balanceAtMonthEnd).toBe(800);
    expect(facts.savingsRatePercent).toBe(60);
    expect(facts.emergencyFundMonths).toBe(2);
  });

  test("has nothing to rate in a month without transactions", () => {
    expect(scoreFacts("2026-11", cutoff, { transactions: [], wallets: [], budgets: [], debts: [] })).toBeNull();
  });
});
