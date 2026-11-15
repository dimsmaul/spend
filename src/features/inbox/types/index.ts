export interface InboxItem {
  id: string;
  source: "RECEIPT" | "BANK_CSV" | "RECURRING" | "MANUAL";
  description: string;
  amount: number;
  date: string;
  category: string;
  wallet_id?: string | null;
  wallet_name?: string | null;
  status: "PENDING" | "APPROVED" | "DISCARDED";
  confidence_score?: number;
  created_at?: string;
}
