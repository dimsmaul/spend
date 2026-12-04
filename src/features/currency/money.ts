/**
 * An amount typed or imported as text. Thousands separators are dropped; a last "." or "," with
 * one or two digits after it is the decimal point: "Rp 1.234.567" is 1234567, "12.50" is 12.5,
 * "1.234,56" is 1234.56. NaN when there is no digit.
 */
export function parseAmount(text: string): number {
  const cleaned = text.replace(/[^\d.,]/g, "");
  const decimal = cleaned.match(/^(.*)[.,](\d{1,2})$/);
  const whole = (decimal ? decimal[1] : cleaned).replace(/\D/g, "");
  if (!whole && !decimal) return NaN;
  return Number(`${whole || "0"}.${decimal ? decimal[2] : "0"}`);
}

/** An amount in `currency` in base units at the given rates; null when no rate is known. */
export function toBase(amount: number, currency: string, base: string, rates: Record<string, number>): number | null {
  if (!currency || currency === base) return amount;
  const rate = rates[currency];
  return rate ? Math.round(amount * rate * 100) / 100 : null;
}

/** What a transaction adds to totals: its stored base amount, or the amount where none is stored. */
export const baseAmount = (t: { amount: number; base_amount?: number | null }): number =>
  t.base_amount ?? t.amount;
