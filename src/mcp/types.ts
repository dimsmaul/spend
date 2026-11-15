import { z } from "zod";

// ==========================================
// Tool 1: check_balances
// ==========================================
export const checkBalancesSchema = z.object({
  wallet_type: z
    .enum(["BANK", "E_WALLET", "CASH", "INVESTMENT"])
    .optional()
    .describe("Optional filter by wallet category (BANK, E_WALLET, CASH, INVESTMENT)"),
  include_archived: z
    .boolean()
    .optional()
    .default(false)
    .describe("Include archived wallets (default: false)"),
  wallet_id: z
    .string()
    .optional()
    .describe("Optional specific wallet UUID to inspect"),
});

export const checkBalancesShape = checkBalancesSchema.shape;
export type CheckBalancesInput = z.input<typeof checkBalancesSchema>;
export type CheckBalancesOutputModel = z.output<typeof checkBalancesSchema>;

export interface WalletBalanceItem {
  id: string;
  name: string;
  type: "BANK" | "E_WALLET" | "CASH" | "INVESTMENT";
  balance: number;
  currency: string;
  icon?: string;
  is_archived?: boolean;
}

export interface CheckBalancesOutput {
  wallets: WalletBalanceItem[];
  total_balance: number;
  by_type: Record<string, number>;
  wallet_count: number;
  currency: string;
}

// ==========================================
// Tool 2: add_transaction
// ==========================================
export const addTransactionSchema = z.object({
  type: z
    .enum(["INCOME", "EXPENSE", "TRANSFER"])
    .default("EXPENSE")
    .describe("Transaction type (INCOME, EXPENSE, or TRANSFER)"),
  amount: z
    .coerce
    .number()
    .positive("Transaction amount must be greater than zero")
    .describe("Transaction amount in local currency (e.g. 50000)"),
  category: z
    .string()
    .optional()
    .default("Lainnya")
    .describe("Category name (e.g. Kuliner, Belanja, Transport, Tagihan, Pendapatan, Investasi)"),
  description: z
    .string()
    .min(1, "Description is required")
    .describe("Short description / merchant name / memo"),
  wallet_id: z
    .string()
    .min(1, "Source wallet_id is required")
    .describe("UUID of the source wallet"),
  to_wallet_id: z
    .string()
    .optional()
    .describe("UUID of destination wallet (required if type is TRANSFER)"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
    .optional()
    .describe("Transaction date in YYYY-MM-DD format (defaults to current date)"),
  notes: z
    .string()
    .optional()
    .describe("Optional additional notes"),
  admin_fee: z
    .coerce
    .number()
    .min(0)
    .optional()
    .default(0)
    .describe("Optional admin / transfer fee"),
});

export const addTransactionShape = addTransactionSchema.shape;
export type AddTransactionInput = z.input<typeof addTransactionSchema>;
export type AddTransactionParsed = z.output<typeof addTransactionSchema>;

export interface AddTransactionOutput {
  success: boolean;
  transaction: {
    id: string;
    type: "INCOME" | "EXPENSE" | "TRANSFER";
    amount: number;
    category: string;
    description: string;
    date: string;
    wallet_id: string;
    wallet_name: string;
    to_wallet_id?: string;
    to_wallet_name?: string;
    notes?: string;
    admin_fee?: number;
  };
  wallet_summary: {
    source_wallet: {
      id: string;
      name: string;
      new_balance: number;
    };
    destination_wallet?: {
      id: string;
      name: string;
      new_balance: number;
    };
  };
  wallet_balance_updated: number;
  budget_impact?: {
    category: string;
    period: string;
    new_spent_amount: number;
    target_amount: number;
    remaining_amount: number;
    is_over_budget: boolean;
  };
}

// ==========================================
// Tool 3: query_budgets
// ==========================================
export const queryBudgetsSchema = z.object({
  period: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Period must be in YYYY-MM format")
    .optional()
    .describe("Budget month in YYYY-MM format (e.g. 2026-11, defaults to current month)"),
  category: z
    .string()
    .optional()
    .describe("Optional category name filter"),
});

export const queryBudgetsShape = queryBudgetsSchema.shape;
export type QueryBudgetsInput = z.input<typeof queryBudgetsSchema>;
export type QueryBudgetsParsed = z.output<typeof queryBudgetsSchema>;

export interface BudgetItemSummary {
  id: string;
  category: string;
  target_amount: number;
  spent_amount: number;
  remaining_amount: number;
  percentage_used: number;
  is_over_budget: boolean;
  status: "ON_TRACK" | "WARNING" | "OVER_BUDGET";
  color?: string;
}

export interface QueryBudgetsOutput {
  period: string;
  budgets: BudgetItemSummary[];
  total_target: number;
  total_spent: number;
  total_remaining: number;
  overall_percentage: number;
  over_budget_categories: string[];
}

// ==========================================
// Tool 4: get_investments_summary
// ==========================================
export const getInvestmentsSummarySchema = z.object({
  type: z
    .enum(["ALL", "STOCK", "CRYPTO", "GOLD", "MUTUAL_FUND", "DEPOSITO"])
    .optional()
    .default("ALL")
    .describe("Asset type filter (ALL, STOCK, CRYPTO, GOLD, MUTUAL_FUND, DEPOSITO)"),
});

export const getInvestmentsSummaryShape = getInvestmentsSummarySchema.shape;
export type GetInvestmentsSummaryInput = z.input<typeof getInvestmentsSummarySchema>;
export type GetInvestmentsSummaryParsed = z.output<typeof getInvestmentsSummarySchema>;

export interface InvestmentHoldingSummary {
  id: string;
  symbol: string;
  name: string;
  type: "STOCK" | "CRYPTO" | "GOLD" | "MUTUAL_FUND" | "DEPOSITO";
  units: number;
  avg_buy_price: number;
  current_price: number;
  currency: string;
  total_cost: number;
  current_value: number;
  unrealized_gain_loss: number;
  unrealized_gain_loss_pct: number;
}

export interface AssetAllocationItem {
  type: string;
  total_value: number;
  percentage: number;
}

export interface GetInvestmentsSummaryOutput {
  holdings: InvestmentHoldingSummary[];
  total_portfolio_cost: number;
  total_portfolio_value: number;
  total_unrealized_gain_loss: number;
  total_return_pct: number;
  asset_allocation: AssetAllocationItem[];
}

// ==========================================
// Tool 5: manage_inbox_receipts
// ==========================================
export const manageInboxReceiptsSchema = z.object({
  action: z
    .enum(["LIST", "APPROVE", "DISCARD"])
    .describe("Action to perform on staged receipts: LIST, APPROVE, or DISCARD"),
  inbox_id: z
    .string()
    .optional()
    .describe("UUID of the inbox item (required for APPROVE or DISCARD)"),
  item_id: z
    .string()
    .optional()
    .describe("Alternative alias for inbox_id"),
  wallet_id: z
    .string()
    .optional()
    .describe("Destination/source wallet UUID to assign when approving"),
  category: z
    .string()
    .optional()
    .describe("Category override when approving receipt"),
  type: z
    .enum(["EXPENSE", "INCOME"])
    .optional()
    .default("EXPENSE")
    .describe("Transaction type when approving receipt (default: EXPENSE)"),
  status_filter: z
    .enum(["PENDING", "APPROVED", "DISCARDED", "ALL"])
    .optional()
    .describe("Filter status when listing inbox receipts (default: PENDING)"),
});

export const manageInboxReceiptsShape = manageInboxReceiptsSchema.shape;
export type ManageInboxReceiptsInput = z.input<typeof manageInboxReceiptsSchema>;
export type ManageInboxReceiptsParsed = z.output<typeof manageInboxReceiptsSchema>;

export interface ManageInboxReceiptsOutput {
  action: "LIST" | "APPROVE" | "DISCARD";
  message: string;
  items?: Array<{
    id: string;
    source: string;
    description: string;
    amount: number;
    date: string;
    category: string;
    wallet_id?: string | null;
    wallet_name?: string | null;
    status: "PENDING" | "APPROVED" | "DISCARDED";
    confidence_score?: number;
    created_at?: string;
  }>;
  count?: number;
  approved_transaction_id?: string;
  transaction?: Record<string, unknown>;
  inbox_id?: string;
}

// ==========================================
// Tool 6: generate_financial_report
// ==========================================
export const generateFinancialReportSchema = z.object({
  period: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Period must be in YYYY-MM format")
    .optional()
    .describe("Report month in YYYY-MM format (defaults to current month)"),
  include_health_score: z
    .boolean()
    .optional()
    .default(true)
    .describe("Whether to include the Financial Health Score and recommendations"),
  start_date: z
    .string()
    .optional()
    .describe("Optional start date for custom range (YYYY-MM-DD)"),
  end_date: z
    .string()
    .optional()
    .describe("Optional end date for custom range (YYYY-MM-DD)"),
});

export const generateFinancialReportShape = generateFinancialReportSchema.shape;
export type GenerateFinancialReportInput = z.input<typeof generateFinancialReportSchema>;
export type GenerateFinancialReportParsed = z.output<typeof generateFinancialReportSchema>;

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
}

export interface FinancialHealthScore {
  score: number;
  status: "EXCELLENT" | "HEALTHY" | "FAIR" | "CRITICAL";
  summary: string;
  savings_rate_score: number;
  liquidity_cushion_score: number;
  budget_discipline_score: number;
}

export interface GenerateFinancialReportOutput {
  period: string;
  cashflow: {
    income: number;
    expense: number;
    net_savings: number;
    savings_rate_pct: number;
  };
  category_breakdown: CategoryBreakdownItem[];
  net_worth: {
    liquid_cash: number;
    investments_value: number;
    total_net_worth: number;
  };
  budget_summary?: {
    total_target: number;
    total_spent: number;
    over_budget_count: number;
  };
  financial_health?: FinancialHealthScore;
}

// ==========================================
// Standard MCP Response Contracts
// ==========================================
export interface McpTextContent {
  type: "text";
  text: string;
}

export interface McpToolResponse {
  [x: string]: unknown;
  content: McpTextContent[];
  isError?: boolean;
}

export function formatToolResult(data: unknown): McpToolResponse {
  return {
    content: [
      {
        type: "text",
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function formatToolError(error: unknown): McpToolResponse {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
      ? error
      : JSON.stringify(error);
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: message,
      },
    ],
  };
}
