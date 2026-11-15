import type { TransactionType } from "@/types";

export interface RecurringRule {
  id: string;
  name: string;
  amount: number;
  type: TransactionType;
  interval: "MONTHLY" | "WEEKLY" | "YEARLY";
  next_due_date: string;
  wallet_id?: string | null;
  wallet_name?: string | null;
  category: string;
  is_paused: boolean;
  created_at?: string;
}
