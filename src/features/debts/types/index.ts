export type DebtType = "PAYABLE" | "RECEIVABLE";
export type DebtStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export interface Debt {
  id: string;
  type: DebtType;
  person_name: string;
  amount: number;
  remaining_amount: number;
  due_date: string;
  status: DebtStatus;
  wallet_id?: string | null;
  wallet_name?: string | null;
  notes?: string | null;
  created_at?: string;
}

export type DebtTab = "ALL" | "RECEIVABLE" | "PAYABLE" | "PAID";
