export interface List<T> {
  items: T[];
  total: number;
}

export const ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  parent_id: string | null;
  is_active: boolean;
}

export interface AccountInput {
  code: string;
  name: string;
  type: AccountType;
  parent_id: string | null;
  is_active: boolean;
}

export const MAPPING_KEYS = [
  "ar_account_id",
  "ap_account_id",
  "ppn_output_account_id",
  "ppn_input_account_id",
  "pph23_prepaid_account_id",
  "pph23_payable_account_id",
  "pph42_prepaid_account_id",
  "pph42_payable_account_id",
  "retained_earnings_account_id",
] as const;
export type MappingKey = (typeof MAPPING_KEYS)[number];
export type Settings = Partial<Record<MappingKey, string | null>>;

export interface FiscalYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: "OPEN" | "CLOSED";
}

export const JOURNAL_STATUSES = ["DRAFT", "POSTED", "VOID"] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];
export const JOURNAL_SOURCES = ["MANUAL", "INVOICE", "INVOICE_PAYMENT", "BILL", "BILL_PAYMENT", "REVERSAL"] as const;
export type JournalSource = (typeof JOURNAL_SOURCES)[number];

export interface JournalEntry {
  id: string;
  number: string | null;
  date: string;
  memo: string | null;
  status: JournalStatus;
  source_type: JournalSource;
}

export interface JournalLine {
  id?: string;
  line_no?: number;
  account_id: string;
  debit: number;
  credit: number;
  memo: string | null;
  account?: { id: string; code: string; name: string };
}

export interface JournalDetail extends JournalEntry {
  lines: JournalLine[];
}

export interface JournalInput {
  date: string;
  memo: string | null;
  lines: { account_id: string; debit: number; credit: number; memo: string | null }[];
}

export interface JournalFilters {
  from?: string;
  to?: string;
  status?: string;
  source_type?: string;
  page?: number;
}

export interface AccountRef {
  id: string;
  code: string;
  name: string;
  type: AccountType;
}

export interface TrialBalance {
  items: { account: AccountRef; opening: number; debit: number; credit: number; closing: number }[];
}

export interface GeneralLedger {
  account: AccountRef;
  from: string;
  to: string;
  opening: number;
  items: {
    entry_id: string;
    number: string | null;
    date: string;
    entry_memo: string | null;
    memo: string | null;
    debit: number;
    credit: number;
    balance: number;
  }[];
}

interface Section<K extends string> {
  items: ({ account: AccountRef } & Record<K, number>)[];
  total: number;
}

export interface BalanceSheet {
  as_of: string;
  assets: Section<"balance">;
  liabilities: Section<"balance">;
  equity: Section<"balance"> & { current_profit: number };
}

export interface ProfitLoss {
  from: string;
  to: string;
  revenue: Section<"amount">;
  expense: Section<"amount">;
  net: number;
}

export interface PpnRow {
  invoice_id?: string;
  bill_id?: string;
  number: string | null;
  date: string;
  contact_name: string | null;
  npwp: string | null;
  dpp: number;
  ppn: number;
}

export interface PpnRecap {
  output: PpnRow[];
  input: PpnRow[];
  total_output: number;
  total_input: number;
  net: number;
}

export type WhtType = "PPH23" | "PPH4_2";
export type WhtSide = "withheld_from_us" | "withheld_by_us";

export interface WhtRecap {
  type: WhtType;
  side: WhtSide;
  items: {
    payment_id: string;
    date: string;
    document_number: string | null;
    contact_name: string | null;
    npwp: string | null;
    nik: string | null;
    base: number;
    rate: number;
    amount: number;
  }[];
  total: number;
}
