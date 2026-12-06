// The contract's money maths. Pure. All sums go through integer sen (BigInt) so floors are exact.

export const PPN_RATE = 0.12;

export type PpnMode = "NONE" | "DPP_NILAI_LAIN" | "FULL";
export type WhtType = "NONE" | "PPH23" | "PPH4_2";

export interface LineInput {
  qty: number;
  unit_price: number;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const sen = (n: number) => BigInt(Math.round(n * 100));
/** floor(sen * num / den) in whole rupiah, never negative. */
const floorRupiah = (senAmount: bigint, num: bigint, den: bigint) => Number((senAmount * num) / (den * 100n));

/** qty x unit_price in rupiah, exact in integers (qty has 4 decimals, price 2), rounded half-up to sen. */
export function lineAmount(qty: number, unit_price: number): number {
  const prod = BigInt(Math.round(qty * 1e4)) * BigInt(Math.round(unit_price * 100)); // units of 1e-6 rupiah
  return Number((prod + 5000n) / 10000n) / 100;
}

export function computeDocument<L extends LineInput>(
  lines: L[],
  ppn_mode: PpnMode,
  wht_type: WhtType,
  wht_rate: number,
) {
  const out = lines.map((line) => ({ ...line, amount: lineAmount(line.qty, line.unit_price) }));
  const subtotalSen = out.reduce((sum, l) => sum + sen(l.amount), 0n);
  const subtotal = Number(subtotalSen) / 100;

  const dppRupiah = ppn_mode === "DPP_NILAI_LAIN" ? floorRupiah(subtotalSen, 11n, 12n) : null;
  const dpp = dppRupiah ?? subtotal;
  const dppSen = dppRupiah === null ? subtotalSen : BigInt(dppRupiah) * 100n;

  // PPN_RATE = 0.12 = 12/100
  const ppn = ppn_mode === "NONE" ? 0 : floorRupiah(dppSen, 12n, 100n);
  const total = round2(subtotal + ppn);
  const wht_amount = wht_type === "NONE" ? 0 : floorRupiah(subtotalSen, BigInt(Math.round(wht_rate * 10000)), 10000n);

  return { lines: out, subtotal, dpp, ppn, total, wht_amount };
}

/**
 * Withholding presets (`GET /tax/presets`). `rate` is a fraction, like `wht_rate`.
 * `tax_object_code` is the Bupot Unifikasi Kode Objek Pajak; null where one preset spans several codes or
 * the code is not verified (see the README). Check against the current DJP list before filing.
 */
export const WHT_PRESETS = [
  { key: "PPH23_JASA", wht_type: "PPH23", label: "PPh 23 jasa", rate: 0.02, tax_object_code: "24-104-14" },
  // dividen, bunga, royalti and hadiah each have their own code, so no single one fits
  { key: "PPH23_DIVIDEN_BUNGA_ROYALTI_HADIAH", wht_type: "PPH23", label: "PPh 23 dividen/bunga/royalti/hadiah", rate: 0.15, tax_object_code: null },
  { key: "PPH4_2_SEWA", wht_type: "PPH4_2", label: "PPh 4(2) sewa tanah/bangunan", rate: 0.1, tax_object_code: "28-409-01" },
  { key: "PPH4_2_KONSTRUKSI_KECIL", wht_type: "PPH4_2", label: "PPh 4(2) jasa konstruksi pelaksana kualifikasi kecil", rate: 0.0175, tax_object_code: null },
  { key: "PPH4_2_KONSTRUKSI_MENENGAH_BESAR", wht_type: "PPH4_2", label: "PPh 4(2) jasa konstruksi pelaksana kualifikasi menengah/besar", rate: 0.0265, tax_object_code: null },
  { key: "PPH4_2_KONSTRUKSI_TANPA_KUALIFIKASI", wht_type: "PPH4_2", label: "PPh 4(2) jasa konstruksi pelaksana tanpa kualifikasi", rate: 0.04, tax_object_code: null },
  { key: "PPH4_2_KONSULTANSI_BERKUALIFIKASI", wht_type: "PPH4_2", label: "PPh 4(2) konsultansi konstruksi berkualifikasi", rate: 0.035, tax_object_code: null },
  { key: "PPH4_2_KONSULTANSI_TANPA_KUALIFIKASI", wht_type: "PPH4_2", label: "PPh 4(2) konsultansi konstruksi tanpa kualifikasi", rate: 0.06, tax_object_code: null },
] as const;
