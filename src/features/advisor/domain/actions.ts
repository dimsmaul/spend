// Changes the advisor proposes at the end of an answer. The app decides which run at once and which
// wait for Confirm (see `needsConfirm`). Anything that does not parse cleanly is refused as a whole:
// a half-read list is worse than none. No dependencies, so the same file serves the mobile app.
import type { Wallet } from '@/types';

export interface ImportRow {
  date: string;
  type: 'INCOME' | 'EXPENSE';
  amount: number;
  category: string;
  description: string;
}

export type WalletKind = 'BANK' | 'E_WALLET' | 'CASH' | 'INVESTMENT';

export interface TransactionFields extends ImportRow {
  wallet: string;
}
export interface WalletFields {
  name: string;
  type: WalletKind;
  balance: number;
  /** ISO code; the base currency when left out. */
  currency?: string;
}
export interface BudgetFields {
  name: string;
  limit: number;
  categories: string[];
}

/** Money between two of the user's wallets. `toAmount` is what arrives when the currencies differ. */
export interface TransferFields {
  date: string;
  from: string;
  to: string;
  amount: number;
  toAmount?: number;
  fee?: number;
  description: string;
}
export type Interval = 'MONTHLY' | 'WEEKLY' | 'YEARLY';
export interface RecurringFields {
  name: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  interval: Interval;
  /** First date it runs. */
  next: string;
  category: string;
  wallet: string;
  /** TRANSFER only. */
  toWallet?: string;
  fee?: number;
}
/** What may change on an inbox draft before it is approved. */
export interface DraftFields {
  category: string;
  wallet: string;
  date: string;
  description: string;
  type: 'INCOME' | 'EXPENSE';
}
export interface RuleFields {
  category: string;
  pattern: string;
}

export type Change =
  | ({ op: 'add'; kind: 'transaction' } & TransactionFields)
  | ({ op: 'add'; kind: 'wallet' } & WalletFields)
  | ({ op: 'add'; kind: 'budget' } & BudgetFields)
  | ({ op: 'add'; kind: 'transfer' } & TransferFields)
  | ({ op: 'add'; kind: 'recurring' } & RecurringFields)
  | ({ op: 'add'; kind: 'rule' } & RuleFields)
  | { op: 'edit'; kind: 'transaction'; ref: string; fields: Partial<TransactionFields> }
  | { op: 'edit'; kind: 'wallet'; ref: string; fields: Partial<WalletFields> }
  | { op: 'edit'; kind: 'budget'; ref: string; fields: Partial<BudgetFields> }
  | { op: 'edit'; kind: 'rule'; ref: string; fields: Partial<RuleFields> }
  | { op: 'edit'; kind: 'draft'; ref: string; fields: Partial<DraftFields> }
  /** Record an inbox draft as a transaction, or throw it away. */
  | { op: 'approve'; kind: 'draft'; ref: string }
  | { op: 'discard'; kind: 'draft'; ref: string }
  /** Every inbox draft gets the category its description's first matching category rule picks. */
  | { op: 'rules'; kind: 'inbox' }
  | { op: 'delete'; kind: 'transaction' | 'wallet' | 'budget'; ref: string }
  /** An income or expense becomes a transfer with `wallet` (the other side), or a transfer goes back. */
  | { op: 'convert'; kind: 'transaction'; ref: string; to: 'TRANSFER'; wallet: string; fee?: number }
  | { op: 'convert'; kind: 'transaction'; ref: string; to: 'INCOME' | 'EXPENSE' }
  /** A recurring rule that repeats this transaction from its next occurrence. */
  | { op: 'recur'; kind: 'transaction'; ref: string; interval: Interval }
  | { op: 'pause'; kind: 'recurring'; ref: string }
  | { op: 'resume'; kind: 'recurring'; ref: string };

/** Many transactions at once: which ones (all criteria must hold) and what to set on them. */
export interface BulkFilter {
  from?: string;
  to?: string;
  wallets?: string[];
  categories?: string[];
  type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  q?: string;
  min?: number;
  max?: number;
}
export interface BulkSet {
  category?: string;
  /** Category := what the user's category rules pick for the description. */
  rules?: true;
  wallet?: string;
  description?: string;
  /** Turn each row into a transfer with this wallet (merged with its matching row there when one exists). */
  transfer?: string;
  /** With `transfer` only: the admin fee of each transfer. */
  fee?: number;
}
export interface BulkRequest {
  filter: BulkFilter;
  set: BulkSet;
}

export type Proposal =
  | { kind: 'import'; wallet: string; rows: ImportRow[] }
  | { kind: 'move'; from: string; to: string }
  | { kind: 'bulk'; bulk: BulkRequest }
  | { kind: 'changes'; changes: Change[] };

/** Run as soon as the answer arrives: adding and editing transactions, wallets and budgets (as before). */
const RUNS_AT_ONCE = new Set(['add:transaction', 'add:wallet', 'add:budget', 'edit:transaction', 'edit:wallet', 'edit:budget', 'edit:draft']);

/**
 * The one place that says what waits for Confirm: deletes, and everything newer than plain adds and
 * edits (transfers, conversions, recurring rules, category rules). Imports, moves and bulk edits are
 * separate proposals and always show their card.
 */
export const waitsForConfirm = (change: Change) => !RUNS_AT_ONCE.has(`${change.op}:${change.kind}`);

export interface SplitReply {
  /** The answer without the block. */
  text: string;
  proposal: Proposal | null;
  /** An `advisor.action.*` translation key when a block was there but could not be used. */
  error: string | null;
}

/** ponytail: one answer holds at most this many rows (each saves in turn); ask again for the rest. */
export const MAX_ROWS = 100;

// Models sometimes use single quotes or wrap the block in a code fence: both are accepted.
const FENCE_OPEN = /(?:```\w*\s*)?/.source;
const FENCE_CLOSE = /(?:\s*```)?/.source;
const NAME = /["']([^"']+)["']/.source;
const IMPORT = new RegExp(`${FENCE_OPEN}<import\\s+wallet=${NAME}\\s*>([\\s\\S]*?)<\\/import>${FENCE_CLOSE}`, 'i');
const BULK = new RegExp(`${FENCE_OPEN}<bulk\\s*>([\\s\\S]*?)<\\/bulk>${FENCE_CLOSE}`, 'i');
const MOVE = new RegExp(`${FENCE_OPEN}<move\\s+from=${NAME}\\s+to=${NAME}\\s*(?:\\/>|>\\s*<\\/move>)${FENCE_CLOSE}`, 'i');
const CHANGES = new RegExp(`${FENCE_OPEN}<changes\\s*>([\\s\\S]*?)<\\/changes>${FENCE_CLOSE}`, 'i');
const opening = (tag: string) => new RegExp(`${FENCE_OPEN}<${tag}\\b[\\s\\S]*$`, 'i');

function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Positive, to the cent at most (wallets in other currencies have cents). */
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && value > 0 && Number.isSafeInteger(Math.round(value * 100)) &&
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const isFee = (value: unknown) => value === 0 || isAmount(value);
const isCurrency = (value: unknown) => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
const TX_TYPES = ['INCOME', 'EXPENSE'];
const WALLET_TYPES = ['BANK', 'E_WALLET', 'CASH', 'INVESTMENT'];
const INTERVALS = ['MONTHLY', 'WEEKLY', 'YEARLY'];

function parseRow(line: string): ImportRow | null {
  const [date, type, amount, category, ...rest] = line.split('|').map((field) => field.trim());
  const description = rest.join(' | ').trim();
  if (!isRealDate(date) || !TX_TYPES.includes(type)) return null;
  // Cents only after a "." with one or two digits: "50.000" stays ambiguous and is refused.
  if (!/^\d+(\.\d{1,2})?$/.test(amount ?? '') || !isAmount(Number(amount)) || !category) return null;
  return { date, type: type as ImportRow['type'], amount: Number(amount), category, description: description || category };
}

/** Checks each given field; `whole` also requires every field. Returns the cleaned fields or null. */
const CHECKS: Record<'transaction' | 'wallet' | 'budget' | 'transfer' | 'recurring' | 'rule' | 'draft', Record<string, (value: any) => boolean>> = {
  transaction: {
    date: isRealDate,
    type: (v) => TX_TYPES.includes(v),
    amount: isAmount,
    category: isText,
    description: (v) => typeof v === 'string',
    wallet: isText,
  },
  wallet: {
    name: isText,
    type: (v) => WALLET_TYPES.includes(v),
    balance: (v) => typeof v === 'number' && Number.isSafeInteger(v),
    currency: isCurrency,
  },
  budget: {
    name: isText,
    limit: isAmount,
    categories: (v) => Array.isArray(v) && v.length > 0 && v.every(isText),
  },
  transfer: {
    date: isRealDate,
    from: isText,
    to: isText,
    amount: isAmount,
    toAmount: isAmount,
    fee: isFee,
    description: (v) => typeof v === 'string',
  },
  recurring: {
    name: isText,
    type: (v) => [...TX_TYPES, 'TRANSFER'].includes(v),
    amount: isAmount,
    interval: (v) => INTERVALS.includes(v),
    next: isRealDate,
    category: isText,
    wallet: isText,
    toWallet: isText,
    fee: isFee,
  },
  rule: {
    category: isText,
    pattern: (v) => isText(v) && v.length <= 200,
  },
  draft: {
    category: isText,
    wallet: isText,
    date: isRealDate,
    description: isText,
    type: (v) => TX_TYPES.includes(v),
  },
};

/** Fields an add may leave out. */
const OPTIONAL: Record<string, string[]> = {
  transaction: ['description'],
  wallet: ['currency'],
  transfer: ['toAmount', 'fee', 'description'],
  recurring: ['toWallet', 'fee'],
};

function fieldsOf(kind: keyof typeof CHECKS, source: Record<string, unknown>, whole: boolean) {
  const checks = CHECKS[kind];
  const fields: Record<string, unknown> = {};
  for (const [name, check] of Object.entries(checks)) {
    if (!(name in source)) {
      // A description may be left out; it falls back to the category (or "Transfer").
      if (whole && !OPTIONAL[kind]?.includes(name)) return null;
      continue;
    }
    if (!check(source[name])) return null;
    fields[name] = typeof source[name] === 'string' ? (source[name] as string).trim() : source[name];
  }
  return fields;
}

/** The first letter of a ref says its kind (see `REF_LETTER` in context.ts). */
const KIND_OF_REF: Record<string, 'transaction' | 'wallet' | 'budget' | 'recurring' | 'rule' | 'draft'> = {
  t: 'transaction',
  w: 'wallet',
  b: 'budget',
  r: 'recurring',
  k: 'rule',
  i: 'draft',
};
/** What each op may do to which kind of ref. */
const REF_OPS: Record<string, string[]> = {
  edit: ['transaction', 'wallet', 'budget', 'rule', 'draft'],
  approve: ['draft'],
  discard: ['draft'],
  delete: ['transaction', 'wallet', 'budget'],
  convert: ['transaction'],
  recur: ['transaction'],
  pause: ['recurring'],
  resume: ['recurring'],
};

/** The fields of a line besides op, ref and kind: exactly the allowed ones, each valid; else null. */
function onlyFields(rest: Record<string, unknown>, checks: Record<string, (value: any) => boolean>, required: string[]) {
  const names = Object.keys(rest);
  if (names.some((name) => !(name in checks) || !checks[name](rest[name]))) return null;
  if (required.some((name) => !(name in rest))) return null;
  return rest;
}

function parseChange(line: string): Change | null {
  let raw: any;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  if (raw.op === 'add') {
    const kind = raw.kind;
    if (!(kind in CHECKS)) return null;
    const fields = fieldsOf(kind, raw, true);
    if (!fields) return null;
    if (kind === 'transaction' && !fields.description) fields.description = fields.category;
    if (kind === 'transfer') {
      if (String(fields.from).toLowerCase() === String(fields.to).toLowerCase()) return null;
      if (!fields.description) fields.description = 'Transfer';
    }
    // A destination and a fee belong to a transfer rule only, and a transfer rule needs its destination.
    if (kind === 'recurring' && (fields.type === 'TRANSFER') !== ('toWallet' in fields)) return null;
    if (kind === 'recurring' && fields.type !== 'TRANSFER' && 'fee' in fields) return null;
    return { op: 'add', kind, ...fields } as Change;
  }
  // The only line without a ref: it covers every draft in the inbox.
  if (raw.op === 'rules') return raw.kind === 'inbox' && Object.keys(raw).length === 2 ? { op: 'rules', kind: 'inbox' } : null;
  if (!(raw.op in REF_OPS)) return null;
  const kind = typeof raw.ref === 'string' ? KIND_OF_REF[raw.ref[0]] : undefined;
  if (!kind || !/^[twbrki][0-9a-z]{4,}$/.test(raw.ref) || !REF_OPS[raw.op].includes(kind)) return null;
  // Models copy "kind" from the add lines; fine as long as it agrees with the ref.
  if ('kind' in raw && raw.kind !== kind) return null;
  const { op, ref, kind: _kind, ...rest } = raw;
  if (op === 'delete' || op === 'pause' || op === 'resume' || op === 'approve' || op === 'discard') {
    return Object.keys(rest).length ? null : ({ op, kind, ref } as Change);
  }
  if (op === 'recur') {
    const ok = onlyFields(rest, { interval: (v) => INTERVALS.includes(v) }, []);
    return ok ? { op, kind: 'transaction', ref, interval: (ok.interval as Interval) ?? 'MONTHLY' } : null;
  }
  if (op === 'convert') {
    if (rest.to === 'TRANSFER') {
      const ok = onlyFields(rest, { to: () => true, wallet: isText, fee: isFee }, ['wallet']);
      return ok ? ({ op, kind: 'transaction', ref, ...ok, wallet: String(ok.wallet).trim() } as Change) : null;
    }
    const ok = onlyFields(rest, { to: (v) => TX_TYPES.includes(v) }, ['to']);
    return ok ? ({ op, kind: 'transaction', ref, to: ok.to } as Change) : null;
  }
  // A wallet's currency is set when it is made: its balance and rows are in it.
  if (kind === 'wallet' && 'currency' in rest) return null;
  const fields = fieldsOf(kind as keyof typeof CHECKS, rest, false);
  // Unknown fields are refused rather than ignored: they mean the model misunderstood.
  if (!fields || Object.keys(fields).length === 0 || Object.keys(rest).length !== Object.keys(fields).length) return null;
  return { op: 'edit', kind, ref, fields } as Change;
}

const textList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isText);
const FILTER_CHECKS: Record<string, (value: any) => boolean> = {
  from: isRealDate,
  to: isRealDate,
  wallets: textList,
  categories: textList,
  type: (v) => [...TX_TYPES, 'TRANSFER'].includes(v),
  q: isText,
  min: (v) => typeof v === 'number' && v >= 0,
  max: isAmount,
};
const SET_CHECKS: Record<string, (value: any) => boolean> = {
  category: isText,
  rules: (v) => v === true,
  wallet: isText,
  description: isText,
  transfer: isText,
  fee: isFee,
};

/**
 * A bulk edit: at least one criterion (never "every transaction" by accident) and at least one thing
 * to set; a category cannot be both named and taken from the rules. Turning rows into transfers is
 * done on its own (with an optional fee), never together with another change.
 */
function parseBulk(body: string): BulkRequest | null {
  let raw: any;
  try {
    raw = JSON.parse(body.trim());
  } catch {
    return null;
  }
  const filter = raw?.filter;
  const set = raw?.set;
  if (!filter || typeof filter !== 'object' || !set || typeof set !== 'object') return null;
  if (Object.keys(raw).some((key) => key !== 'filter' && key !== 'set')) return null;
  if (!onlyFields(filter, FILTER_CHECKS, []) || Object.keys(filter).length === 0) return null;
  if (!onlyFields(set, SET_CHECKS, []) || Object.keys(set).length === 0) return null;
  if ('category' in set && 'rules' in set) return null;
  if ('transfer' in set ? Object.keys(set).some((key) => key !== 'transfer' && key !== 'fee') : 'fee' in set) return null;
  if (filter.from && filter.to && filter.from > filter.to) return null;
  return { filter, set };
}

const linesOf = (body: string) => body.split('\n').map((line) => line.trim()).filter(Boolean);

export function splitReply(reply: string): SplitReply {
  const matches = { import: IMPORT.exec(reply), move: MOVE.exec(reply), changes: CHANGES.exec(reply), bulk: BULK.exec(reply) };
  const text = reply.replace(IMPORT, '').replace(MOVE, '').replace(CHANGES, '').replace(BULK, '').trim();
  const refused = (error: string, rest = text) => ({ text: rest, proposal: null, error });

  // An opening tag without its end means the answer was cut off.
  for (const tag of ['import', 'move', 'changes', 'bulk'] as const) {
    if (!matches[tag] && new RegExp(`<${tag}\\b`, 'i').test(reply)) {
      return refused(tag === 'move' ? 'advisor.action.invalid' : 'advisor.action.truncated', text.replace(opening(tag), '').trim());
    }
  }
  if (Object.values(matches).filter(Boolean).length > 1) return refused('advisor.action.invalid');

  if (matches.move) {
    const [from, to] = [matches.move[1].trim(), matches.move[2].trim()];
    if (from.toLowerCase() === to.toLowerCase()) return refused('advisor.action.invalid');
    return { text, proposal: { kind: 'move', from, to }, error: null };
  }

  if (matches.bulk) {
    const bulk = parseBulk(matches.bulk[1]);
    return bulk ? { text, proposal: { kind: 'bulk', bulk }, error: null } : refused('advisor.action.invalid');
  }

  if (matches.import) {
    const rows = linesOf(matches.import[2]).map(parseRow);
    if (rows.length === 0 || rows.length > MAX_ROWS || rows.some((row) => row === null)) return refused('advisor.action.invalid');
    return { text, proposal: { kind: 'import', wallet: matches.import[1].trim(), rows: rows as ImportRow[] }, error: null };
  }

  if (matches.changes) {
    const changes = linesOf(matches.changes[1]).map(parseChange);
    if (changes.length === 0 || changes.length > MAX_ROWS || changes.some((change) => change === null)) {
      return refused('advisor.action.invalid');
    }
    return { text, proposal: { kind: 'changes', changes: changes as Change[] }, error: null };
  }

  return { text, proposal: null, error: null };
}

/** The one wallet with this name (case and spaces ignored); null when none or several match. */
export function resolveWallet(name: string, wallets: Wallet[]): Wallet | null {
  const key = name.trim().toLowerCase();
  const found = wallets.filter((wallet) => wallet.name.trim().toLowerCase() === key);
  return found.length === 1 ? found[0] : null;
}

/** How much a row changes its wallet's balance. */
export const balanceImpact = (row: { type: string; amount: number }) =>
  row.type === 'INCOME' ? row.amount : row.type === 'EXPENSE' ? -row.amount : 0;
