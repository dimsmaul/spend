import { describe, expect, it } from "bun:test";
import { computeDocument, outstanding } from "../document-math";

const one = (unit_price: number, qty = 1) => [{ qty, unit_price }];

describe("computeDocument", () => {
  it("NONE: no PPN, total is the subtotal", () => {
    expect(computeDocument(one(1_000_000), "NONE", "NONE", 0)).toEqual({
      subtotal: 1_000_000, dpp: 1_000_000, ppn: 0, total: 1_000_000, wht: 0,
    });
  });

  it("FULL: 12% of the subtotal", () => {
    expect(computeDocument(one(1_000_000), "FULL", "NONE", 0)).toEqual({
      subtotal: 1_000_000, dpp: 1_000_000, ppn: 120_000, total: 1_120_000, wht: 0,
    });
  });

  it("DPP nilai lain: DPP is floor(11/12 subtotal), PPN floor(12% DPP)", () => {
    // 916666.67 -> 916666; 916666 * 12% = 109999.92 -> 109999
    expect(computeDocument(one(1_000_000), "DPP_NILAI_LAIN", "NONE", 0)).toEqual({
      subtotal: 1_000_000, dpp: 916_666, ppn: 109_999, total: 1_109_999, wht: 0,
    });
  });

  it("withholding is a floored share of the subtotal, only when a type is set", () => {
    // 12345 * 1.75% = 216.0375 -> 216
    expect(computeDocument(one(12_345), "NONE", "PPH4_2", 0.0175).wht).toBe(216);
    // 3 x 333.33 = 999.99; 2% = 19.9998 -> 19
    expect(computeDocument(one(333.33, 3), "NONE", "PPH23", 0.02)).toMatchObject({ subtotal: 999.99, wht: 19 });
    expect(computeDocument(one(1_000_000), "NONE", "NONE", 0.02).wht).toBe(0);
  });

  it("rounds each line half-up in integer sen", () => {
    expect(computeDocument(one(2.01, 0.5), "NONE", "NONE", 0).subtotal).toBe(1.01);
    expect(computeDocument(one(0.1, 3), "NONE", "NONE", 0).subtotal).toBe(0.3);
  });

  it("sums line amounts exactly in cents", () => {
    const lines = [{ qty: 1, unit_price: 0.1 }, { qty: 1, unit_price: 0.2 }];
    expect(computeDocument(lines, "NONE", "NONE", 0).subtotal).toBe(0.3);
    expect(computeDocument([], "FULL", "PPH23", 0.02)).toEqual({ subtotal: 0, dpp: 0, ppn: 0, total: 0, wht: 0 });
  });
});

describe("outstanding", () => {
  it("is total minus paid minus withholding settled", () => {
    expect(outstanding({ total: 1_110_000, paid_amount: 500_000, wht_settled: 20_000 })).toBe(590_000);
    expect(outstanding({ total: "100.10", paid_amount: "0.1", wht_settled: 0 })).toBe(100);
  });
});
