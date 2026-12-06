export interface DraftLine {
  account_id: string;
  debit: string;
  credit: string;
  memo: string;
}

const cents = (v: string) => Math.round((Number(v) || 0) * 100);

/** Totals in whole cents, so 0.1 + 0.2 balances against 0.3. */
export function lineTotals(lines: DraftLine[]) {
  const debit = lines.reduce((s, l) => s + cents(l.debit), 0);
  const credit = lines.reduce((s, l) => s + cents(l.credit), 0);
  return { debit: debit / 100, credit: credit / 100, balanced: debit === credit && debit > 0 };
}

/** A line needs an account and exactly one side above zero (the service's rule). */
export const lineValid = (l: DraftLine) => !!l.account_id && cents(l.debit) > 0 !== cents(l.credit) > 0;
