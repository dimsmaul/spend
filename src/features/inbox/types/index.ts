import type { TransactionType } from "@/types";

export type InboxSource = "RECEIPT" | "BANK_CSV" | "BANK_PDF" | "RECURRING" | "MANUAL";

export interface InboxItem {
  id: string;
  source: InboxSource;
  /** What approving records. Kept in `raw_data.type`; drafts without it are expenses. */
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  category: string;
  wallet_id?: string | null;
  wallet_name?: string | null;
  status: "PENDING" | "APPROVED" | "DISCARDED";
  confidence_score?: number;
  created_at?: string;
  /** Storage path of a receipt photo sent to a bot; deleted after seven days. */
  photo?: string | null;
  /** The receipt date could not be read, so `date` is the day it arrived. */
  date_guessed?: boolean;
}
