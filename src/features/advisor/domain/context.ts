// Turns the mentioned records into the text sent to the AI. Only what is listed here leaves the app:
// no ids, no account numbers, no debt notes. Records the advisor may change get a short ref instead
// (a hash of the id), which only this app can turn back into the record.
import type { Budget } from '@/features/budgets/types';
import type { Debt } from '@/features/debts/types';
import type { CategoryRule } from '@/features/categories/rules';
import type { InboxItem } from '@/features/inbox/types';
import type { RecurringRule } from '@/features/recurring/types';
import { baseAmount } from '@/features/currency/money';
import type { Goal, Transaction, Wallet } from '@/types';

import type { MentionKind } from './mentions';

/** The server refuses more than this. Longer data is reported to the user, never cut silently. */
export const MAX_CONTEXT = 120_000;

export interface ContextData {
  transactions?: Transaction[];
  budgets?: Budget[];
  wallets?: Wallet[];
  goals?: Goal[];
  debts?: Debt[];
  recurring?: RecurringRule[];
  rules?: CategoryRule[];
  /** PENDING inbox drafts. */
  inbox?: InboxItem[];
  /** The base currency; IDR when not given. */
  currency?: string;
}

export interface Period {
  label: string; // YYYY-MM
  start: string;
  end: string;
}

/** One record per line; text typed by the user cannot add lines or columns. */
const line = (...fields: (string | number)[]) =>
  fields.map((field) => String(field).replace(/[\r\n|]+/g, ' ').trim()).join(' | ');

const section = (title: string, header: string, rows: string[]) =>
  [`## ${title}`, ...(rows.length ? [header, ...rows] : ['(no records)'])].join('\n');

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export type RefKind = 'transaction' | 'wallet' | 'budget' | 'recurring' | 'rule' | 'draft';
/** The first letter of a ref says its kind (read back in actions.ts). */
const REF_LETTER: Record<RefKind, string> = { transaction: 't', wallet: 'w', budget: 'b', recurring: 'r', rule: 'k', draft: 'i' };
export type RefMap = Map<string, { kind: RefKind; record: any }>;

/** FNV-1a: the same id always gives the same ref, and a ref does not reveal the id. */
function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0');
}

/** A short, stable ref like "t4kq9"; longer only if two records of the list would clash. */
function addRef(refs: RefMap | undefined, kind: RefKind, record: { id: string }): string {
  if (!refs) return '-';
  const full = REF_LETTER[kind] + hash(`${kind}:${record.id}`);
  for (let size = 5; size <= full.length; size++) {
    const ref = full.slice(0, size);
    const taken = refs.get(ref);
    if (!taken || taken.record.id === record.id) {
      refs.set(ref, { kind, record });
      return ref;
    }
  }
  return '-';
}

/** An amount, with its currency only when it is not the base one ("12.5 USD"). */
const money = (amount: number, currency: string | undefined, base: string) =>
  currency && currency !== base ? `${amount} ${currency}` : amount;

/** A row's amount in its wallet's currency, then what it is worth in the base one when that differs. */
const rowAmount = (tx: Transaction, base: string) =>
  tx.currency && tx.currency !== base ? `${tx.amount} ${tx.currency} (= ${baseAmount(tx)} ${base})` : tx.amount;

function transactionSection(all: Transaction[], period: Period, wallets: Wallet[], base: string, refs?: RefMap) {
  const list = all.filter((tx) => tx.date >= period.start && tx.date <= period.end);
  // Totals are in the base currency.
  const of = (type: Transaction['type']) =>
    sum(list.filter((tx) => tx.type === type).map(baseAmount));
  const byCategory = new Map<string, number>();
  for (const tx of list.filter((t) => t.type === 'EXPENSE')) {
    byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + baseAmount(tx));
  }
  // Totals are worked out here, so the model does not have to add up the rows itself.
  const totals = [
    `income total: ${of('INCOME')}`,
    `expense total: ${of('EXPENSE')}`,
    ...[...byCategory]
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount]) => `expense in ${line(name)}: ${amount}`),
  ].join('\n');
  const nameOf = (id?: string | null) => wallets.find((w) => w.id === id)?.name ?? '-';
  const walletName = (tx: Transaction) => tx.wallet_name ?? nameOf(tx.wallet_id);
  const currencyOf = (id?: string | null) => wallets.find((w) => w.id === id)?.currency;
  // A transfer names both wallets, what arrived (when another currency) and the fee.
  const amountOf = (tx: Transaction) => {
    if (tx.type !== 'TRANSFER') return rowAmount(tx, base);
    const received = tx.to_amount != null ? ` -> ${money(tx.to_amount, currencyOf(tx.to_wallet_id), base)} received` : '';
    return `${rowAmount(tx, base)}${received}${tx.admin_fee ? ` + fee ${tx.admin_fee}` : ''}`;
  };
  return `${section(
    `Transactions, ${period.start} to ${period.end} (${list.length})`,
    'ref | date | type | amount | category | description | wallet',
    list.map((tx) =>
      line(
        addRef(refs, 'transaction', tx),
        tx.date,
        tx.type,
        amountOf(tx),
        tx.category,
        tx.description,
        tx.type === 'TRANSFER' ? `${walletName(tx)} -> ${nameOf(tx.to_wallet_id)}` : walletName(tx),
      ),
    ),
  )}\n${totals}`;
}

/** Opens every data block, so dates without a year can be placed. */
export const todayLine = (today: string, currency = 'IDR') => `Today: ${today}. Currency: ${currency}.`;

export function buildContext(
  kinds: MentionKind[],
  data: ContextData,
  period: Period,
  today: string,
  /** Filled with the ref of every record that may be changed. */
  refs?: RefMap,
): string {
  if (kinds.length === 0) return '';
  const base = data.currency ?? 'IDR';
  const builders: Record<MentionKind, () => string> = {
    transactions: () => transactionSection(data.transactions ?? [], period, data.wallets ?? [], base, refs),
    budgets: () =>
      section(
        `Budgets of month ${period.label} (${period.start} to ${period.end})`,
        'ref | name | limit | spent | left',
        (data.budgets ?? []).map((b) =>
          line(addRef(refs, 'budget', b), b.category, b.target_amount, b.spent_amount, b.target_amount - b.spent_amount),
        ),
      ),
    wallets: () =>
      section(
        'Wallets (current balances)',
        'ref | name | type | currency | balance (in its currency)',
        (data.wallets ?? []).map((w) => line(addRef(refs, 'wallet', w), w.name, w.type, w.currency || base, w.balance)),
      ),
    goals: () =>
      section(
        'Savings goals',
        'name | target | saved | deadline',
        (data.goals ?? []).map((g) =>
          line(g.name, g.target_amount, g.current_amount, g.deadline ?? '-'),
        ),
      ),
    debts: () =>
      section(
        'Debts (PAYABLE: the user owes; RECEIVABLE: the user is owed)',
        'party | type | total | remaining | due | status',
        (data.debts ?? []).map((d) =>
          line(d.person_name, d.type, d.amount, d.remaining_amount, d.due_date, d.status),
        ),
      ),
    recurring: () => {
      const wallets = data.wallets ?? [];
      const nameOf = (id?: string | null) => wallets.find((w) => w.id === id)?.name ?? '-';
      return section(
        'Recurring schedules (amount in the paying wallet currency)',
        'ref | name | status | type | amount | interval | next date | category | wallet',
        (data.recurring ?? []).map((r) =>
          line(
            addRef(refs, 'recurring', r),
            r.name,
            r.is_paused ? 'paused' : 'active',
            r.type,
            r.type === 'TRANSFER' && r.admin_fee ? `${r.amount} + fee ${r.admin_fee}` : r.amount,
            r.interval,
            r.next_due_date,
            r.category,
            r.type === 'TRANSFER' ? `${r.wallet_name ?? nameOf(r.wallet_id)} -> ${nameOf(r.to_wallet_id)}` : (r.wallet_name ?? nameOf(r.wallet_id)),
          ),
        ),
      );
    },
    inbox: () => {
      const wallets = data.wallets ?? [];
      const wallet = (item: InboxItem) => wallets.find((w) => w.id === item.wallet_id);
      return section(
        'Inbox drafts (not recorded yet; approving records them as transactions)',
        'ref | date | type | amount | category | description | wallet | source',
        (data.inbox ?? []).map((item) =>
          line(
            addRef(refs, 'draft', item),
            item.date,
            item.type,
            // In the draft's wallet's currency; the base one while it has no wallet.
            money(item.amount, wallet(item)?.currency, base),
            item.category,
            item.description,
            wallet(item)?.name ?? (item.wallet_name || '-'),
            item.source,
          ),
        ),
      );
    },
    rules: () =>
      section(
        'Category rules (checked top to bottom, the first pattern that matches a description wins)',
        'ref | category | pattern (the rest of the line, exactly as written)',
        [...(data.rules ?? [])]
          .sort((a, b) => a.position - b.position)
          // A pattern may hold "|", so it goes last and keeps it; only line breaks are taken out.
          .map((r) => `${line(addRef(refs, 'rule', r), r.category)} | ${r.pattern.replace(/[\r\n]+/g, ' ')}`),
      ),
  };
  return [todayLine(today, base), ...kinds.map((kind) => builders[kind]())].join('\n\n');
}
