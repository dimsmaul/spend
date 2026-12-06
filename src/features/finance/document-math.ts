// Port of the finance service's money.ts (CONTRACT.md "Money maths"): a live preview only, the server is authoritative.
// Sums run through integer sen (BigInt) so the floors are exact.

export type PpnMode = "NONE" | "DPP_NILAI_LAIN" | "FULL";
export type WhtKind = "NONE" | "PPH23" | "PPH4_2";

export interface LineAmounts {
  qty: number;
  unit_price: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const sen = (n: number) => BigInt(Math.round(n * 100));
/** Line amount, the server's integer half-up: qty (4 decimals) x price (sen), rounded to sen. */
const lineAmount = (qty: number, unitPrice: number) => {
  const prod = BigInt(Math.round(qty * 1e4)) * BigInt(Math.round(unitPrice * 100));
  return Number((prod + 5000n) / 10000n) / 100;
};
/** floor(sen * num / den) in whole rupiah. */
const floorRupiah = (s: bigint, num: bigint, den: bigint) => Number((s * num) / (den * 100n));

export function computeDocument(lines: LineAmounts[], ppnMode: PpnMode, whtType: WhtKind, whtRate: number) {
  const subtotalSen = lines.reduce((sum, l) => sum + sen(lineAmount(l.qty, l.unit_price)), 0n);
  const subtotal = Number(subtotalSen) / 100;
  const dppRupiah = ppnMode === "DPP_NILAI_LAIN" ? floorRupiah(subtotalSen, 11n, 12n) : null;
  const dpp = dppRupiah ?? subtotal;
  const dppSen = dppRupiah === null ? subtotalSen : BigInt(dppRupiah) * 100n;
  const ppn = ppnMode === "NONE" ? 0 : floorRupiah(dppSen, 12n, 100n);
  const total = round2(subtotal + ppn);
  const wht = whtType === "NONE" ? 0 : floorRupiah(subtotalSen, BigInt(Math.round(whtRate * 10000)), 10000n);
  return { subtotal, dpp, ppn, total, wht };
}

/** What is still to be settled: total minus cash paid minus withholding settled. */
export const outstanding = (d: { total: number | string; paid_amount: number | string; wht_settled: number | string }) =>
  round2(Number(d.total) - Number(d.paid_amount) - Number(d.wht_settled));
