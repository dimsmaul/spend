export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  wallet_id: string;
  wallet_name?: string;
  /** TRANSFER only: the wallet that receives `amount` (wallet_id is the one that pays amount + admin_fee). */
  to_wallet_id?: string | null;
  admin_fee?: number;
  receipt_url?: string | null;
  goal_id?: string | null;
  goal_name?: string | null;
  /** The wallet's currency; `amount` is in it. Missing on rows saved before multi-currency. */
  currency?: string;
  /** The amount in the base currency (set by the database): what totals add up. */
  base_amount?: number;
  /** TRANSFER between currencies: the amount the receiving wallet got, in its own currency. */
  to_amount?: number;
}

export interface UpdateWalletGoalsParams {
  walletId: string;
  goalIds: string[];
}

export type WalletType = "BANK" | "E_WALLET" | "CASH" | "INVESTMENT";

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  balance: number;
  currency: string;
  icon?: string;
  accountNumber?: string;
  account_number?: string;
  goal_ids?: string[];
}

export interface AIAdvisorMessage {
  id: string;
  role: "user" | "model";
  text: string;
  created_at: string;
}

export interface Goal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline?: string | null;
  wallet_id?: string | null;
  wallet_name?: string | null;
  icon?: string | null;
  is_emergency_fund?: boolean;
  created_at?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  currency: string;
  use_decimals: boolean;
  pin_enabled: boolean;
}

export type UserRole = "admin" | "member";
export type AccessStatus = "active" | "invited" | "disabled";

export interface AuthorizedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccessStatus;
  invitedAt?: string;
  createdAt: string;
}

