// Money helpers and the formatter with currencies. Made-up amounts only.
import { describe, expect, it } from "bun:test";

import { formatCurrencyValue } from "@/i18n/core";
import { readMoney } from "../../../../supabase/functions/_shared/bot/intake";
import { baseAmount, parseAmount, toBase } from "../money";

describe("formatCurrencyValue", () => {
  it("keeps rupiah as before when decimals are off", () => {
    expect(formatCurrencyValue(1234.5, "id")).toBe("Rp 1.235");
    expect(formatCurrencyValue(1234.5, "en", "IDR", false)).toBe("Rp 1,235");
    expect(formatCurrencyValue(-1500000, "id", "IDR")).toBe("-Rp 1.500.000");
  });

  it("shows rupiah cents when decimals are on", () => {
    expect(formatCurrencyValue(1234.5, "id", "IDR", true)).toBe("Rp 1.234,50");
    expect(formatCurrencyValue(1234.5, "en", "IDR", true)).toBe("Rp 1,234.50");
    expect(formatCurrencyValue(-0.004, "en", "IDR", true)).toBe("Rp 0.00");
    expect(formatCurrencyValue(-12.346, "en", "IDR", true)).toBe("-Rp 12.35");
  });

  it("gives other currencies their own symbol and decimals, whatever the setting", () => {
    expect(formatCurrencyValue(12.5, "en", "USD")).toBe("$12.50");
    expect(formatCurrencyValue(12.5, "en", "USD", true)).toBe("$12.50");
    expect(formatCurrencyValue(-3, "en", "EUR")).toBe("-€3.00");
    expect(formatCurrencyValue(1500, "en", "JPY")).toBe("¥1,500");
    expect(formatCurrencyValue(NaN, "en", "USD")).toBe("$0.00");
  });

  it("falls back to the code for a currency Intl does not know", () => {
    expect(formatCurrencyValue(5, "en", "ZZ")).toBe("ZZ 5");
  });
});

describe("parseAmount", () => {
  it("drops thousands separators and keeps cents", () => {
    expect(parseAmount("Rp 1.234.567")).toBe(1234567);
    expect(parseAmount("1,234,567.89")).toBe(1234567.89);
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("12.50")).toBe(12.5);
    expect(parseAmount("12.500")).toBe(12500);
    expect(parseAmount(" 750000 ")).toBe(750000);
  });

  it("is NaN without a digit", () => {
    expect(parseAmount("")).toBeNaN();
    expect(parseAmount("Rp")).toBeNaN();
  });
});

describe("readMoney (bot)", () => {
  it("reads numbers and text to the cent, positive only", () => {
    expect(readMoney(47730)).toBe(47730);
    expect(readMoney("47.730")).toBe(47730);
    expect(readMoney("12.50")).toBe(12.5);
    expect(readMoney(12.345)).toBe(12.35);
    expect(readMoney("abc")).toBe(0);
    expect(readMoney(-5)).toBe(0);
    expect(readMoney(null)).toBe(0);
  });
});

describe("toBase and baseAmount", () => {
  const rates = { USD: 16100, JPY: 105.25 };

  it("converts at the given rate, rounded to the cent", () => {
    expect(toBase(10.5, "USD", "IDR", rates)).toBe(169050);
    expect(toBase(3, "JPY", "IDR", rates)).toBe(315.75);
    expect(toBase(1000, "IDR", "IDR", rates)).toBe(1000);
  });

  it("is null when no rate is known", () => {
    expect(toBase(1, "EUR", "IDR", rates)).toBeNull();
  });

  it("prefers the stored base amount", () => {
    expect(baseAmount({ amount: 10, base_amount: 161000 })).toBe(161000);
    expect(baseAmount({ amount: 10 })).toBe(10);
    expect(baseAmount({ amount: 10, base_amount: null })).toBe(10);
  });
});
