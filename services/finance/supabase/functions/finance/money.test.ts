import { describe, expect, it } from "bun:test";
import { computeDocument, lineAmount, round2, WHT_PRESETS } from "./money";

const line = (qty: number, unit_price: number) => ({ qty, unit_price });

describe("money", () => {
  it("rounds to 2 decimals", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.344)).toBe(2.34);
    expect(round2(10)).toBe(10);
  });

  it("computes line amounts and subtotal", () => {
    const d = computeDocument([line(3, 33.33), line(2, 1000)], "NONE", "NONE", 0);
    expect(d.lines.map((l) => l.amount)).toEqual([99.99, 2000]);
    expect(d.subtotal).toBe(2099.99);
    expect(d).toMatchObject({ dpp: 2099.99, ppn: 0, total: 2099.99, wht_amount: 0 });
  });

  it("lineAmount is exact in integers, half-up to sen", () => {
    expect(lineAmount(0.5, 2.01)).toBe(1.01); // 1.005 exactly, rounds up
    expect(lineAmount(3, 0.1)).toBe(0.3);
    expect(lineAmount(0.0001, 0.01)).toBe(0); // 1e-6 rupiah
    expect(lineAmount(1.5, 0.01)).toBe(0.02); // 0.015 -> 0.02
    expect(lineAmount(1e6, 9_999_999.99)).toBe(9_999_999_990_000);
    expect(lineAmount(1234.5678, 8765.43)).toBe(10_821_517.63); // 10821517.6267... -> .63
  });

  it("NONE: no PPN", () => {
    expect(computeDocument([line(1, 1_000_000)], "NONE", "NONE", 0)).toMatchObject({ dpp: 1_000_000, ppn: 0, total: 1_000_000 });
  });

  it("DPP nilai lain: dpp = floor(subtotal * 11/12), ppn = floor(dpp * 12%)", () => {
    // 1_000_000 * 11/12 = 916_666.67 -> 916_666 ; * 0.12 = 109_999.92 -> 109_999
    const d = computeDocument([line(1, 1_000_000)], "DPP_NILAI_LAIN", "NONE", 0);
    expect(d).toMatchObject({ subtotal: 1_000_000, dpp: 916_666, ppn: 109_999, total: 1_109_999 });
    // exact: 1_200_000 -> dpp 1_100_000, ppn 132_000
    expect(computeDocument([line(1, 1_200_000)], "DPP_NILAI_LAIN", "NONE", 0)).toMatchObject({ dpp: 1_100_000, ppn: 132_000 });
  });

  it("FULL: dpp = subtotal, ppn = floor(subtotal * 12%)", () => {
    expect(computeDocument([line(1, 1_000_000)], "FULL", "NONE", 0)).toMatchObject({ dpp: 1_000_000, ppn: 120_000, total: 1_120_000 });
    // 99_999.99 * 0.12 = 11_999.9988 -> 11_999
    expect(computeDocument([line(1, 99_999.99)], "FULL", "NONE", 0)).toMatchObject({ subtotal: 99_999.99, ppn: 11_999, total: 111_998.99 });
  });

  it("withholding is floor(subtotal * rate), on the subtotal", () => {
    expect(computeDocument([line(1, 1_000_000)], "FULL", "PPH23", 0.02).wht_amount).toBe(20_000);
    // 1_234_567 * 0.0175 = 21_604.9225 -> 21_604
    expect(computeDocument([line(1, 1_234_567)], "NONE", "PPH4_2", 0.0175).wht_amount).toBe(21_604);
    expect(computeDocument([line(1, 1_000_000)], "NONE", "NONE", 0.02).wht_amount).toBe(0);
  });

  it("is exact for large amounts", () => {
    const d = computeDocument([line(1, 99_999_999_999.99)], "DPP_NILAI_LAIN", "PPH23", 0.02);
    expect(d.dpp).toBe(91_666_666_666); // floor(99_999_999_999.99 * 11 / 12)
    expect(d.ppn).toBe(10_999_999_999); // floor(91_666_666_666 * 0.12) = 10_999_999_999.92
    expect(d.wht_amount).toBe(1_999_999_999); // floor(1_999_999_999.9998)
  });

  it("has the contract's presets", () => {
    const rate = (key: string) => WHT_PRESETS.find((p) => p.key === key)?.rate;
    expect(WHT_PRESETS).toHaveLength(8);
    expect(rate("PPH23_JASA")).toBe(0.02);
    expect(rate("PPH23_DIVIDEN_BUNGA_ROYALTI_HADIAH")).toBe(0.15);
    expect(rate("PPH4_2_SEWA")).toBe(0.1);
    expect(rate("PPH4_2_KONSTRUKSI_KECIL")).toBe(0.0175);
    expect(rate("PPH4_2_KONSTRUKSI_MENENGAH_BESAR")).toBe(0.0265);
    expect(rate("PPH4_2_KONSTRUKSI_TANPA_KUALIFIKASI")).toBe(0.04);
    expect(rate("PPH4_2_KONSULTANSI_BERKUALIFIKASI")).toBe(0.035);
    expect(rate("PPH4_2_KONSULTANSI_TANPA_KUALIFIKASI")).toBe(0.06);
  });
});
