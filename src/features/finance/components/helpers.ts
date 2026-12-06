import type { Account } from "../types";

/** Accounts as `1-1100 Kas` select options; inactive ones are left out unless `keep` is the current value. */
export const accountOptions = (accounts: Account[], keep?: string) =>
  accounts
    .filter((a) => a.is_active || a.id === keep)
    .map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }));

/** Right-aligned numeric table cell content. */
export const num = "text-right tabular-nums";
