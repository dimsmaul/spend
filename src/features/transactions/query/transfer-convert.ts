import type { Transaction } from "@/types";
import { deleteTransaction, updateTransaction } from "./transactions";
import type { UpdateTransactionParams } from "../types";

/**
 * Converting a transaction to a TRANSFER keeps its category, description and date (so a revert loses nothing).
 * - EXPENSE: the transaction's wallet keeps paying, `otherWalletId` receives.
 * - INCOME: `otherWalletId` becomes the payer and the transaction's wallet keeps receiving.
 * Wallet balances, budget spend and goal attribution are re-derived by `updateTransaction`.
 */
export function buildConvertParams(tx: Transaction, otherWalletId: string, adminFee = 0): UpdateTransactionParams {
  if (tx.type === "TRANSFER") throw new Error("transactions.errors.alreadyTransfer");
  if (!otherWalletId || otherWalletId === tx.wallet_id) throw new Error("wallets.errors.sameWallet");
  const fee = Math.max(0, Number(adminFee) || 0);
  return tx.type === "EXPENSE"
    ? { id: tx.id, type: "TRANSFER", wallet_id: tx.wallet_id, to_wallet_id: otherWalletId, admin_fee: fee }
    : { id: tx.id, type: "TRANSFER", wallet_id: otherWalletId, to_wallet_id: tx.wallet_id, admin_fee: fee };
}

/**
 * Undo of a conversion. As EXPENSE the paying wallet is kept (the receiver loses the credit); as INCOME the
 * receiving wallet is kept (the payer gets its money back).
 */
export function buildRevertParams(tx: Transaction, as: "EXPENSE" | "INCOME"): UpdateTransactionParams {
  if (tx.type !== "TRANSFER") throw new Error("transactions.errors.notTransfer");
  const keep = as === "EXPENSE" ? tx.wallet_id : tx.to_wallet_id;
  if (!keep) throw new Error("transactions.errors.transferWalletRequired");
  return { id: tx.id, type: as, wallet_id: keep, to_wallet_id: null, admin_fee: 0 };
}

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);

/**
 * Rows that may be the other half of the same money movement: the opposite type, same amount, another wallet,
 * dated within `days`. Closest date first.
 */
export function findTransferMatches(tx: Transaction, all: Transaction[], days = 3): Transaction[] {
  if (tx.type === "TRANSFER") return [];
  const want = tx.type === "EXPENSE" ? "INCOME" : "EXPENSE";
  return all
    .filter(
      (o) =>
        o.id !== tx.id &&
        o.type === want &&
        o.amount === tx.amount &&
        o.wallet_id !== tx.wallet_id &&
        Math.abs(dayNumber(o.date) - dayNumber(tx.date)) <= days
    )
    .sort((a, b) => Math.abs(dayNumber(a.date) - dayNumber(tx.date)) - Math.abs(dayNumber(b.date) - dayNumber(tx.date)));
}

/**
 * One transfer that was imported as two rows (an expense in wallet A, an income in wallet B): the expense
 * becomes the A -> B transfer and the income row is deleted. The transfer moves exactly what the two rows
 * moved, so no balance changes. If deleting the income fails the conversion is undone.
 */
export async function mergeIntoTransfer(expense: Transaction, income: Transaction): Promise<void> {
  if (expense.type !== "EXPENSE" || income.type !== "INCOME") throw new Error("transactions.errors.mergeTypes");
  if (expense.amount !== income.amount) throw new Error("transactions.errors.mergeAmount");
  await updateTransaction(buildConvertParams(expense, income.wallet_id, 0));
  try {
    await deleteTransaction(income.id);
  } catch (err) {
    await updateTransaction({ id: expense.id, type: "EXPENSE", wallet_id: expense.wallet_id, to_wallet_id: null, admin_fee: 0 }).catch(
      () => {}
    );
    throw err;
  }
}
