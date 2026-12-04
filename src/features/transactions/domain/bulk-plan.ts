// Bulk edit, planning half: which transactions a selector picks, and what a patch would do to each.
// Pure (no network, no React, no clock) so the Transactions page, the advisor and tests share it.
// The plan is shown to the user first; `applyBulkEdit` (query/bulk-edit.ts) then carries it out.
import type { Goal, Transaction, Wallet } from "@/types";
import { getConnectedGoalsForWallet } from "@/features/wallets/query/wallets";
import { compilePattern, createMatcher, type CategoryRule } from "@/features/categories/rules";
import { DEFAULT_CUTOFF, type CutoffConfig } from "@/features/cutoff/query/cutoff-math";
import type { UpdateTransactionParams } from "../types";
import {
  filterTransactions,
  LIST_FILTERS,
  resolveRange,
  type DateRange,
  type TransactionFilters,
} from "../hooks/transaction-filters";

/**
 * Which transactions to touch. Plain JSON (ids, not names), so the advisor can send one.
 * `ids`, `filter` and `range` combine with AND; at least one must be given: an empty selector picks nothing.
 */
export interface BulkSelector {
  /** Explicit transaction ids. `[]` picks nothing. */
  ids?: string[];
  /** Any part of the list filters; the rest comes from LIST_FILTERS (all dates). `{}` = every transaction. */
  filter?: Partial<TransactionFilters>;
  /** Resolved dates; wins over filter.range / from / to. Also usable without `filter`. */
  range?: DateRange;
  /** Only rows whose description this category rule's pattern matches (whether or not it is the winning rule). */
  ruleId?: string;
}

export type BulkPatch =
  /** Any subset of these fields; each one given is set on every selected row. */
  | {
      kind: "set";
      category?: string;
      wallet_id?: string;
      /** YYYY-MM-DD */
      date?: string;
      type?: "EXPENSE" | "INCOME";
      description?: string;
    }
  /** Re-categorise each row by the user's category rules (rows no rule matches are skipped). */
  | { kind: "applyRules" }
  | { kind: "delete" };

export type BulkSkipReason =
  /** A transfer: its category, type and wallets are not bulk-edited (date and description are). */
  | "transfer"
  /** The new wallet uses another currency than the row; the database would refuse the move. */
  | "walletCurrency"
  /** No rule matches the description (applyRules). */
  | "noRule"
  /** The row already has these values. */
  | "unchanged";

export interface BulkChange {
  id: string;
  before: Transaction;
  /** null when the row is deleted. */
  after: Transaction | null;
  /** What `updateTransaction` gets; null for a delete. */
  params: UpdateTransactionParams | null;
}

export interface BulkPlan {
  patch: BulkPatch;
  /** How many rows the selector picked (changes + skipped). */
  selected: number;
  changes: BulkChange[];
  skipped: { tx: Transaction; reason: BulkSkipReason }[];
}

export interface BulkContext {
  transactions: Transaction[];
  wallets: Wallet[];
  /** The user's category rules; needed for `ruleId` and applyRules. */
  rules?: CategoryRule[];
  /** When given, a goal not linked to a row's new wallet is unlinked (as the edit form does). */
  goals?: Goal[];
  /** For a filter's budget-period ranges; not needed when `selector.range` is given. */
  cutoff?: CutoffConfig;
  /** YYYY-MM-DD, for relative ranges ("30d"); not needed when `selector.range` is given. */
  today?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ERR = "transactions.bulk.errors.";

/** The rows a selector picks, in list order. Throws (i18n key) for an empty selector or an unknown rule. */
export function selectTransactions(ctx: BulkContext, selector: BulkSelector): Transaction[] {
  if (!selector.ids && !selector.filter && !selector.range) throw new Error(ERR + "emptySelector");
  let rows = ctx.transactions;
  if (selector.ids) {
    const ids = new Set(selector.ids);
    rows = rows.filter((tx) => ids.has(tx.id));
  }
  if (selector.filter || selector.range) {
    const f = { ...LIST_FILTERS, ...selector.filter };
    if (f.range !== "all" && f.range !== "custom" && !selector.range && !ctx.today) throw new Error(ERR + "noToday");
    rows = filterTransactions(rows, f, selector.range ?? resolveRange(f, ctx.cutoff ?? DEFAULT_CUTOFF, ctx.today ?? ""));
  }
  if (selector.ruleId) {
    const rule = (ctx.rules ?? []).find((r) => r.id === selector.ruleId);
    const compiled = rule && compilePattern(rule.pattern);
    if (!compiled || !compiled.ok) throw new Error(ERR + "unknownRule");
    rows = rows.filter((tx) => compiled.regex.test(tx.description ?? ""));
  }
  return rows;
}

function checkPatch(patch: BulkPatch, ctx: BulkContext) {
  if (patch.kind !== "set") return;
  const fields = (["category", "wallet_id", "date", "type", "description"] as const).filter((k) => patch[k] !== undefined);
  if (fields.length === 0) throw new Error(ERR + "emptyPatch");
  if (patch.category !== undefined && !patch.category.trim()) throw new Error(ERR + "invalidCategory");
  if (patch.description !== undefined && !patch.description.trim()) throw new Error(ERR + "invalidDescription");
  if (patch.date !== undefined && (!DATE.test(patch.date) || Number.isNaN(Date.parse(patch.date)))) {
    throw new Error(ERR + "invalidDate");
  }
  if (patch.type !== undefined && patch.type !== "EXPENSE" && patch.type !== "INCOME") throw new Error(ERR + "invalidType");
  if (patch.wallet_id !== undefined && !ctx.wallets.some((w) => w.id === patch.wallet_id)) {
    throw new Error(ERR + "unknownWallet");
  }
}

/**
 * What `patch` would do to every row `selector` picks: the rows that change (before -> after, and the
 * update to send) and the rows skipped, with why. Throws (i18n key) for a selector or patch that cannot be used.
 */
export function planBulkEdit(ctx: BulkContext, selector: BulkSelector, patch: BulkPatch): BulkPlan {
  checkPatch(patch, ctx);
  const rows = selectTransactions(ctx, selector);
  const matcher = patch.kind === "applyRules" ? createMatcher(ctx.rules ?? []) : null;
  const plan: BulkPlan = { patch, selected: rows.length, changes: [], skipped: [] };
  const skip = (tx: Transaction, reason: BulkSkipReason) => plan.skipped.push({ tx, reason });

  for (const tx of rows) {
    if (patch.kind === "delete") {
      plan.changes.push({ id: tx.id, before: tx, after: null, params: null });
      continue;
    }

    const next: Partial<Transaction> = {};
    if (patch.kind === "applyRules") {
      if (tx.type === "TRANSFER") {
        skip(tx, "transfer");
        continue;
      }
      const category = matcher!.first(tx.description ?? "")?.category;
      if (!category) {
        skip(tx, "noRule");
        continue;
      }
      next.category = category;
    } else {
      const touchesMoney = patch.category !== undefined || patch.type !== undefined || patch.wallet_id !== undefined;
      if (tx.type === "TRANSFER" && touchesMoney) {
        skip(tx, "transfer");
        continue;
      }
      if (patch.wallet_id !== undefined && patch.wallet_id !== tx.wallet_id) {
        const wallet = ctx.wallets.find((w) => w.id === patch.wallet_id)!;
        // Same check as the database trigger: a row saved in one currency stays in it.
        if (tx.currency && wallet.currency && wallet.currency !== tx.currency) {
          skip(tx, "walletCurrency");
          continue;
        }
        next.wallet_id = wallet.id;
        next.wallet_name = wallet.name;
      }
      if (patch.category !== undefined) next.category = patch.category.trim();
      if (patch.description !== undefined) next.description = patch.description.trim();
      if (patch.date !== undefined) next.date = patch.date;
      if (patch.type !== undefined) next.type = patch.type;
    }

    // Keep only what actually differs.
    const params: UpdateTransactionParams = { id: tx.id };
    for (const key of ["category", "description", "date", "type", "wallet_id"] as const) {
      if (next[key] !== undefined && next[key] !== tx[key]) (params as any)[key] = next[key];
    }
    if (Object.keys(params).length === 1) {
      skip(tx, "unchanged");
      continue;
    }

    const after: Transaction = { ...tx, ...next };
    // Only an expense keeps a goal (updateTransaction drops it), and only one linked to the wallet.
    // A goal that is not in ctx.goals (not loaded yet) is left linked rather than guessed away.
    const walletDropsGoal =
      params.wallet_id && tx.goal_id && ctx.goals?.some((g) => g.id === tx.goal_id) &&
      !getConnectedGoalsForWallet(params.wallet_id, ctx.goals, ctx.wallets).some((g) => g.id === tx.goal_id);
    if (tx.goal_id && (after.type !== "EXPENSE" || walletDropsGoal)) {
      after.goal_id = null;
      after.goal_name = null;
      params.goal_id = null;
    }
    plan.changes.push({ id: tx.id, before: tx, after, params });
  }
  return plan;
}

/** Counts per skip reason, for a summary line. */
export const skipCounts = (plan: BulkPlan) =>
  plan.skipped.reduce<Partial<Record<BulkSkipReason, number>>>((acc, s) => {
    acc[s.reason] = (acc[s.reason] ?? 0) + 1;
    return acc;
  }, {});
