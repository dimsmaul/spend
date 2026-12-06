import { describe, it, expect } from "bun:test";
import type { Transaction } from "@/types";
import { firstOccurrenceAfter, recurringValuesFromTransaction } from "../hooks/recurring-utils";
import { createRecurringRule, runDueRecurringRules } from "../query/recurring";
import { fakeSupabase } from "@/test/fakeSupabase";

const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";

const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: "t1",
  type: "EXPENSE",
  amount: 65000,
  category: "Kuliner",
  description: "Langganan contoh",
  date: "2026-11-08",
  wallet_id: BCA,
  wallet_name: "BCA",
  ...over,
});

describe("recurringValuesFromTransaction (prefill)", () => {
  it("copies amount, type, category, wallet and description and starts one interval after the transaction", () => {
    const v = recurringValuesFromTransaction(tx(), "MONTHLY", "2026-11-20");
    expect(v).toMatchObject({
      name: "Langganan contoh",
      amount: "65000",
      type: "EXPENSE",
      category: "Kuliner",
      wallet_id: BCA,
      interval: "MONTHLY",
      next_due_date: "2026-12-08",
      to_wallet_id: "",
      admin_fee: "",
    });
  });

  it("never starts in the past: an old transaction skips to the first occurrence after today", () => {
    expect(recurringValuesFromTransaction(tx({ date: "2026-01-31" }), "MONTHLY", "2026-11-20").next_due_date).toBe("2026-11-30");
    expect(recurringValuesFromTransaction(tx({ date: "2026-01-05" }), "WEEKLY", "2026-11-20").next_due_date).toBe("2026-11-23");
    expect(recurringValuesFromTransaction(tx({ date: "2024-02-29" }), "YEARLY", "2026-11-20").next_due_date).toBe("2027-02-28");
  });

  it("a transaction dated today starts one interval from today, never today", () => {
    expect(firstOccurrenceAfter("2026-11-20", "MONTHLY", "2026-11-20")).toBe("2026-12-20");
  });

  it("a transaction dated in the future starts one interval after its own date", () => {
    expect(firstOccurrenceAfter("2026-12-25", "MONTHLY", "2026-11-20")).toBe("2027-01-25");
  });

  it("falls back to the category when the description is empty", () => {
    expect(recurringValuesFromTransaction(tx({ description: "  " })).name).toBe("Kuliner");
  });

  it("a transfer carries its destination wallet and fee", () => {
    const v = recurringValuesFromTransaction(tx({ type: "TRANSFER", to_wallet_id: MANDIRI, admin_fee: 2500 }));
    expect(v).toMatchObject({ type: "TRANSFER", to_wallet_id: MANDIRI, admin_fee: "2500" });
  });
});

describe("recurring transfers (API)", () => {
  const base = { name: "Tabungan bulanan", amount: 500000, interval: "MONTHLY" as const, category: "Tabungan", wallet_id: BCA };

  it("a transfer rule needs a destination that differs from the source", async () => {
    await expect(createRecurringRule({ ...base, type: "TRANSFER", next_due_date: "2026-12-01" })).rejects.toThrow(
      "recurring.errors.toWalletRequired"
    );
    await expect(
      createRecurringRule({ ...base, type: "TRANSFER", to_wallet_id: BCA, next_due_date: "2026-12-01" })
    ).rejects.toThrow("recurring.errors.sameWallet");
  });

  it("expense rules never send the transfer columns", async () => {
    const rule = await createRecurringRule({ ...base, type: "EXPENSE", next_due_date: "2026-12-01" });
    const row = fakeSupabase.tables.recurring_rules.find((r) => r.id === rule.id)!;
    expect("to_wallet_id" in row).toBe(false);
  });

  it("the runner posts a due transfer: source debited (amount + fee), destination credited, no budget spend", async () => {
    const bca = Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance);
    const mandiri = Number(fakeSupabase.tables.wallets.find((w) => w.id === MANDIRI)!.balance);
    const rule = await createRecurringRule({
      ...base,
      type: "TRANSFER",
      to_wallet_id: MANDIRI,
      admin_fee: 2500,
      next_due_date: "2026-12-01",
    });
    fakeSupabase.tables.recurring_rules = fakeSupabase.tables.recurring_rules.filter((r) => r.id === rule.id);

    const result = await runDueRecurringRules("2026-12-01");

    expect(result.created).toBe(1);
    expect(result.errors).toEqual([]);
    const posted = fakeSupabase.tables.transactions.find((t) => t.notes === `recurring:${rule.id}`)!;
    expect([posted.type, posted.wallet_id, posted.to_wallet_id]).toEqual(["TRANSFER", BCA, MANDIRI]);
    expect(Number(fakeSupabase.tables.wallets.find((w) => w.id === BCA)!.balance)).toBe(bca - 502500);
    expect(Number(fakeSupabase.tables.wallets.find((w) => w.id === MANDIRI)!.balance)).toBe(mandiri + 500000);
  });

  it("skips a transfer rule whose destination wallet is archived", async () => {
    const rule = await createRecurringRule({ ...base, type: "TRANSFER", to_wallet_id: MANDIRI, next_due_date: "2026-12-01" });
    fakeSupabase.tables.recurring_rules = fakeSupabase.tables.recurring_rules.filter((r) => r.id === rule.id);
    fakeSupabase.tables.wallets.find((w) => w.id === MANDIRI)!.is_archived = true;

    const result = await runDueRecurringRules("2026-12-01");

    expect(result.created).toBe(0);
    expect(result.skipped.map((s) => s.id)).toEqual([rule.id]);
  });
});
