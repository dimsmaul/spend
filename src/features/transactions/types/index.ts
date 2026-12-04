import type { TransactionType } from "@/types";

export interface CreateTransactionParams {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  wallet_id: string;
  date?: string;
  receipt_url?: string | null;
  goal_id?: string | null;
  /** TRANSFER only: destination wallet and the fee paid on top of `amount` by wallet_id. */
  to_wallet_id?: string | null;
  admin_fee?: number;
  /** Free-form tag stored in transactions.notes, e.g. "recurring:<ruleId>" for automatic ones. */
  notes?: string | null;
}

export interface UpdateTransactionParams {
  id: string;
  type?: TransactionType;
  amount?: number;
  category?: string;
  description?: string;
  date?: string;
  wallet_id?: string;
  receipt_url?: string | null;
  goal_id?: string | null;
  to_wallet_id?: string | null;
  admin_fee?: number;
}

export type TransactionFilter = "ALL" | "EXPENSE" | "INCOME";
export type TransactionViewMode = "list" | "calendar";
