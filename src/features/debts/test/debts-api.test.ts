import { describe, it, expect } from "bun:test";
import {
  createDebt,
  fetchDebts,
  recordDebtPayment,
  deleteDebt,
  computeDebtStatus,
  debtPaidPercent,
} from "../query/debts";
import { fakeSupabase } from "@/test/fakeSupabase";

const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";
const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;

describe("B. Debts", () => {
  it("createDebt stores a real wallet and starts UNPAID with remaining = amount", async () => {
    const d = await createDebt({ type: "PAYABLE", person_name: "Andi", amount: 1000, due_date: "2026-12-01", wallet_id: BCA });
    expect(d.status).toBe("UNPAID");
    expect(d.remaining_amount).toBe(1000);
    expect(d.wallet_name).toBe("BCA");
    await expect(createDebt({ type: "PAYABLE", person_name: "x", amount: 0, due_date: "2026-12-01" })).rejects.toThrow(
      "debts.errors.invalidAmount"
    );
  });

  it("partial payment on PAYABLE: PARTIALLY_PAID and wallet balance goes DOWN", async () => {
    // d2: PAYABLE amount 4,500,000, remaining 1,500,000, wallet BCA
    await recordDebtPayment({ debtId: "d2", amount: 500000 });
    const d = fakeSupabase.tables.debts.find((x) => x.id === "d2")!;
    expect(d.remaining_amount).toBe(1000000);
    expect(d.status).toBe("PARTIALLY_PAID");
    expect(walletRow(BCA).balance).toBe(14500000 - 500000);
    expect(fakeSupabase.tables.debt_payments).toHaveLength(1);
  });

  it("full payment on RECEIVABLE: PAID and wallet balance goes UP", async () => {
    await recordDebtPayment({ debtId: "d1", amount: 500000 });
    const d = fakeSupabase.tables.debts.find((x) => x.id === "d1")!;
    expect(d.remaining_amount).toBe(0);
    expect(d.status).toBe("PAID");
    expect(walletRow(BCA).balance).toBe(14500000 + 500000);
  });

  it("first partial payment on an UNPAID debt becomes PARTIALLY_PAID", async () => {
    await recordDebtPayment({ debtId: "d1", amount: 100 });
    expect(fakeSupabase.tables.debts.find((x) => x.id === "d1")!.status).toBe("PARTIALLY_PAID");
  });

  it("rejects overpayment, zero amount, unknown debt; nothing changes", async () => {
    await expect(recordDebtPayment({ debtId: "d1", amount: 500001 })).rejects.toThrow("debts.errors.exceedsRemaining");
    await expect(recordDebtPayment({ debtId: "d1", amount: 0 })).rejects.toThrow("debts.errors.invalidAmount");
    await expect(recordDebtPayment({ debtId: "zzz", amount: 5 })).rejects.toThrow("debts.errors.notFound");
    expect(walletRow(BCA).balance).toBe(14500000);
    expect(fakeSupabase.tables.debts.find((x) => x.id === "d1")!.remaining_amount).toBe(500000);
  });

  it("payment needs a wallet when the debt has none", async () => {
    const d = await createDebt({ type: "PAYABLE", person_name: "NoWallet", amount: 10, due_date: "2026-12-01" });
    await expect(recordDebtPayment({ debtId: d.id, amount: 5 })).rejects.toThrow("debts.errors.walletRequired");
    await recordDebtPayment({ debtId: d.id, amount: 5, walletId: MANDIRI });
    expect(walletRow(MANDIRI).balance).toBe(8250000 - 5);
  });

  it("concurrent payments never lose an update (compare-and-swap)", async () => {
    await Promise.all([
      recordDebtPayment({ debtId: "d1", amount: 100 }),
      recordDebtPayment({ debtId: "d1", amount: 200 }),
      recordDebtPayment({ debtId: "d1", amount: 300 }),
    ]);
    expect(fakeSupabase.tables.debts.find((x) => x.id === "d1")!.remaining_amount).toBe(500000 - 600);
    expect(walletRow(BCA).balance).toBe(14500000 + 600);
  });

  it("status and percent helpers, including amount 0", () => {
    expect(computeDebtStatus(100, 100)).toBe("UNPAID");
    expect(computeDebtStatus(100, 40)).toBe("PARTIALLY_PAID");
    expect(computeDebtStatus(100, 0)).toBe("PAID");
    expect(debtPaidPercent(0, 0)).toBe(0);
    expect(debtPaidPercent(100, 25)).toBe(75);
    expect(debtPaidPercent(100, -50)).toBe(100);
  });

  it("empty table gives [] (no fake rows); errors surface; delete works", async () => {
    await deleteDebt("d1");
    expect((await fetchDebts()).map((d) => d.id)).toEqual(["d2"]);
    fakeSupabase.tables.debts = [];
    expect(await fetchDebts()).toEqual([]);
    fakeSupabase.failTable("debts", "boom");
    await expect(fetchDebts()).rejects.toThrow("boom");
    await expect(deleteDebt("d1")).rejects.toThrow("boom");
  });
});
