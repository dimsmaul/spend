// Runs the advisor's create, edit and delete changes through the app's own functions, one at a time,
// so balances, budgets and goals move exactly as when a member does it by hand.
import { createBudget, deleteBudget, updateBudget } from "@/features/budgets/query/budgets";
import { fetchCategories } from "@/features/categories/query/categories";
import { createCategoryRule, updateCategoryRule } from "@/features/categories/query/rules";
import { createRecurringRule, togglePauseRecurringRule } from "@/features/recurring/query/recurring";
import { recurringValuesFromTransaction } from "@/features/recurring/hooks/recurring-utils";
import { createTransaction, deleteTransaction, updateTransaction } from "@/features/transactions/query/transactions";
import { buildConvertParams, buildRevertParams } from "@/features/transactions/query/transfer-convert";
import { todayLocal } from "@/features/recurring/query/recurring";
import { createWallet, deleteWallet, fetchWallets, transferBetweenWallets, updateWallet } from "@/features/wallets/query/wallets";
import { useCurrencyStore } from "@/stores/currencyStore";
import type { Transaction, Wallet } from "@/types";
import { resolveWallet, type Change } from "../domain/actions";
import type { Period, RefMap } from "../domain/context";
import { PartialApplyError } from "./apply-proposal";

/** A message key with its values: thrown so the receipt can say why a change was not made. */
export class ChangeError extends Error {
  params: Record<string, string>;
  constructor(key: string, params: Record<string, string> = {}) {
    super(key);
    this.params = params;
  }
}

async function walletOf(name: string): Promise<Wallet> {
  // Read fresh each time, so a wallet added earlier in the same answer can be used.
  const wallet = resolveWallet(name, await fetchWallets());
  if (!wallet) throw new ChangeError("advisor.action.unknownWallet", { name });
  return wallet;
}
const walletId = async (name: string) => (await walletOf(name)).id;

const base = () => useCurrencyStore.getState().base;
const currencyOf = (wallet: Pick<Wallet, "currency">) => wallet.currency || base();

/** A schedule or a conversion carries one amount, so between currencies it is refused with `key`. */
function sameCurrency(from: Wallet, to: Wallet, key: string) {
  if (currencyOf(from) !== currencyOf(to)) throw new ChangeError(key);
}

/** Transfers are changed only by converting them back, or deleted. */
function notTransfer(record: Transaction) {
  if (record.type === "TRANSFER") throw new ChangeError("advisor.action.transferLocked");
}

async function categoryIds(names: string[]) {
  const all = await fetchCategories();
  return names.map((name) => {
    const found = all.find((category) => category.name.toLowerCase() === name.trim().toLowerCase());
    if (!found) throw new ChangeError("advisor.action.unknownCategory", { name });
    return found.id;
  });
}

function recordOf(refs: RefMap, change: Extract<Change, { ref: string }>) {
  const entry = refs.get(change.ref);
  if (!entry || entry.kind !== change.kind) throw new ChangeError("advisor.action.unknownRef", { ref: change.ref });
  return entry.record;
}

async function categoryId(name: string) {
  return (await categoryIds([name]))[0];
}

async function runOne(change: Change, refs: RefMap, period: Period): Promise<void> {
  if (change.op === "add") {
    if (change.kind === "transaction") {
      const { wallet, ...row } = change;
      await createTransaction({ ...row, wallet_id: await walletId(wallet) });
    } else if (change.kind === "wallet") {
      await createWallet({ name: change.name, type: change.type, balance: change.balance, currency: change.currency ?? base() });
    } else if (change.kind === "budget") {
      await createBudget({
        category: change.name,
        target_amount: change.limit,
        spent_amount: 0,
        period: period.label,
        category_ids: await categoryIds(change.categories),
      });
    } else if (change.kind === "transfer") {
      const [from, to] = [await walletOf(change.from), await walletOf(change.to)];
      if (from.id === to.id) throw new ChangeError("wallets.errors.sameWallet");
      if (currencyOf(from) !== currencyOf(to)) {
        // Only the wallet transfer writes what arrived in the other currency, and it is always dated today.
        // ponytail: switch to createTransaction once it takes to_amount (asked of the transactions feature).
        if (!change.toAmount) throw new ChangeError("transactions.errors.toAmountRequired");
        if (change.date !== todayLocal()) throw new ChangeError("advisor.action.transferToday");
        await transferBetweenWallets({
          fromWalletId: from.id,
          toWalletId: to.id,
          amount: change.amount,
          toAmount: change.toAmount,
          adminFee: change.fee ?? 0,
          note: change.description,
        });
        return;
      }
      await createTransaction({
        type: "TRANSFER",
        amount: change.amount,
        category: "Transfer Antar Dompet",
        description: change.description,
        date: change.date,
        wallet_id: from.id,
        to_wallet_id: to.id,
        admin_fee: change.fee ?? 0,
      });
    } else if (change.kind === "recurring") {
      const wallet = await walletOf(change.wallet);
      const to = change.toWallet ? await walletOf(change.toWallet) : null;
      if (to) sameCurrency(wallet, to, "advisor.action.recurringCurrency");
      await createRecurringRule({
        name: change.name,
        amount: change.amount,
        type: change.type,
        interval: change.interval,
        next_due_date: change.next,
        category: change.category,
        wallet_id: wallet.id,
        to_wallet_id: to?.id ?? null,
        admin_fee: change.fee ?? 0,
      });
    } else {
      await createCategoryRule({ categoryId: await categoryId(change.category), pattern: change.pattern });
    }
    return;
  }

  const record = recordOf(refs, change);
  if (change.op === "delete") {
    if (change.kind === "transaction") await deleteTransaction(record.id);
    else if (change.kind === "wallet") await deleteWallet(record.id);
    else await deleteBudget(record.id);
    return;
  }
  if (change.kind === "recurring") {
    await togglePauseRecurringRule(record.id, change.op === "pause");
    return;
  }
  if (change.op === "recur") {
    const values = recurringValuesFromTransaction(record, change.interval);
    if (record.type === "TRANSFER") {
      const all = await fetchWallets();
      const [from, to] = [all.find((w) => w.id === record.wallet_id), all.find((w) => w.id === record.to_wallet_id)];
      if (from && to) sameCurrency(from, to, "advisor.action.recurringCurrency");
    }
    await createRecurringRule({
      ...values,
      amount: Number(values.amount),
      to_wallet_id: values.to_wallet_id || null,
      admin_fee: Number(values.admin_fee) || 0,
    });
    return;
  }
  if (change.op === "convert") {
    if (change.to !== "TRANSFER") {
      await updateTransaction(buildRevertParams(record, change.to));
      return;
    }
    const all = await fetchWallets();
    const own = all.find((w) => w.id === record.wallet_id);
    const other = resolveWallet(change.wallet, all);
    if (!other) throw new ChangeError("advisor.action.unknownWallet", { name: change.wallet });
    // The row keeps its one amount, which only means the same on both sides in one currency.
    if (own) sameCurrency(own, other, "advisor.action.convertCurrency");
    await updateTransaction(buildConvertParams(record, other.id, change.fee ?? 0));
    return;
  }

  if (change.kind === "transaction") {
    notTransfer(record);
    const { wallet, ...fields } = change.fields;
    let moveTo = {};
    if (wallet) {
      const target = await walletOf(wallet);
      // Its amount is in its wallet's currency: another currency would change what it is worth.
      if (record.currency && currencyOf(target) !== record.currency) throw new ChangeError("transactions.errors.walletCurrencyChange");
      moveTo = { wallet_id: target.id };
    }
    await updateTransaction({ id: record.id, ...fields, ...moveTo });
  } else if (change.kind === "wallet") {
    await updateWallet(record.id, change.fields);
  } else if (change.kind === "budget") {
    const { name, limit, categories } = change.fields;
    await updateBudget(record.id, {
      ...(name ? { category: name } : {}),
      ...(limit ? { target_amount: limit } : {}),
      ...(categories ? { category_ids: await categoryIds(categories) } : {}),
    });
  } else {
    const { category, pattern } = change.fields;
    await updateCategoryRule(record.id, {
      categoryId: category ? await categoryId(category) : record.categoryId,
      pattern: pattern ?? record.pattern,
    });
  }
}

/** Runs the changes in order and stops at the first failure (`PartialApplyError` says where). */
export async function runChanges(changes: Change[], refs: RefMap, period: Period): Promise<number> {
  for (const [done, change] of changes.entries()) {
    try {
      await runOne(change, refs, period);
    } catch (err) {
      throw new PartialApplyError(done, changes.length, err);
    }
  }
  return changes.length;
}
