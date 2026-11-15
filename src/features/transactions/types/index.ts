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
}

export type TransactionFilter = "ALL" | "EXPENSE" | "INCOME";
export type TransactionViewMode = "list" | "calendar";
