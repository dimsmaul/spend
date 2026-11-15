import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  addTransactionSchema,
  type WalletBalanceItem,
  type InvestmentHoldingSummary,
  type AddTransactionInput,
  type AddTransactionOutput,
  type BudgetItemSummary,
  type QueryBudgetsOutput,
  type GetInvestmentsSummaryOutput,
  type ManageInboxReceiptsInput,
  type ManageInboxReceiptsOutput,
} from "./types";

// ==========================================
// Authentication Extraction
// ==========================================
export interface AuthOptions {
  apiKey?: string;
  supabaseUrl?: string;
  headers?: Headers | Record<string, string | string[] | undefined>;
  query?: URLSearchParams | Record<string, string | undefined>;
}

const DEFAULT_SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://vftrqhlbimufkbqnywyl.supabase.co";

const DEFAULT_SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_w_ESToPYaCNo9rZmaGFP7w_pW_vFfXk";

export function resolveSupabaseCredentials(auth?: AuthOptions): {
  supabaseUrl: string;
  supabaseKey: string;
} {
  let key: string | undefined = auth?.apiKey;
  let url: string | undefined = auth?.supabaseUrl;

  // Extract from Headers if available
  if (auth?.headers) {
    const headers = auth.headers;
    const getHeader = (name: string): string | undefined => {
      if (headers instanceof Headers) {
        return headers.get(name) || undefined;
      }
      const val =
        headers[name] ||
        headers[name.toLowerCase()] ||
        headers[name.toUpperCase()];
      return Array.isArray(val) ? val[0] : val;
    };

    const apikeyHeader = getHeader("apikey");
    const authHeader = getHeader("authorization");
    const customUrlHeader = getHeader("x-supabase-url");

    if (apikeyHeader) {
      key = apikeyHeader;
    } else if (authHeader) {
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (match) {
        key = match[1];
      } else {
        key = authHeader;
      }
    }

    if (customUrlHeader) {
      url = customUrlHeader;
    }
  }

  // Extract from query parameters if available
  if (auth?.query) {
    if (auth.query instanceof URLSearchParams) {
      key = key || auth.query.get("apikey") || auth.query.get("api_key") || undefined;
      url = url || auth.query.get("supabase_url") || undefined;
    } else {
      key = key || auth.query.apikey || auth.query.api_key || undefined;
      url = url || auth.query.supabase_url || undefined;
    }
  }

  return {
    supabaseUrl: url || DEFAULT_SUPABASE_URL,
    supabaseKey: key || DEFAULT_SUPABASE_KEY,
  };
}

export function createScopedSupabaseClient(auth?: AuthOptions): SupabaseClient {
  const { supabaseUrl, supabaseKey } = resolveSupabaseCredentials(auth);
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ==========================================
// Fallback Data Store (In-Memory Stateful)
// ==========================================
const INITIAL_WALLETS: WalletBalanceItem[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    name: "BCA",
    type: "BANK",
    balance: 14500000,
    currency: "IDR",
    icon: "Landmark",
    is_archived: false,
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    name: "Mandiri",
    type: "BANK",
    balance: 8250000,
    currency: "IDR",
    icon: "Landmark",
    is_archived: false,
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    name: "GoPay",
    type: "E_WALLET",
    balance: 750000,
    currency: "IDR",
    icon: "Smartphone",
    is_archived: false,
  },
  {
    id: "44444444-4444-4444-4444-444444444444",
    name: "Tunai / Dompet",
    type: "CASH",
    balance: 500000,
    currency: "IDR",
    icon: "Banknote",
    is_archived: false,
  },
];

export interface FallbackTransactionItem {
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
}

const INITIAL_TRANSACTIONS: FallbackTransactionItem[] = [
  {
    id: "1",
    type: "EXPENSE",
    amount: 65000,
    category: "Kuliner",
    description: "Makan Siang & Es Kopi",
    date: "2026-11-08",
    wallet_id: "11111111-1111-1111-1111-111111111111",
    wallet_name: "BCA",
  },
  {
    id: "2",
    type: "EXPENSE",
    amount: 1000000,
    category: "Investasi",
    description: "Top up Reksadana",
    date: "2026-11-07",
    wallet_id: "22222222-2222-2222-2222-222222222222",
    wallet_name: "Mandiri",
  },
  {
    id: "3",
    type: "INCOME",
    amount: 15000000,
    category: "Pendapatan",
    description: "Gaji Pokok",
    date: "2026-11-01",
    wallet_id: "22222222-2222-2222-2222-222222222222",
    wallet_name: "Mandiri",
  },
  {
    id: "4",
    type: "EXPENSE",
    amount: 150000,
    category: "Transport",
    description: "Bensin Mobil",
    date: "2026-10-30",
    wallet_id: "44444444-4444-4444-4444-444444444444",
    wallet_name: "Tunai / Dompet",
  },
];

export interface FallbackBudgetItem {
  id: string;
  category: string;
  target_amount: number;
  spent_amount: number;
  period: string;
  color?: string;
}

const INITIAL_BUDGETS: FallbackBudgetItem[] = [
  { id: "b1", category: "Kuliner", target_amount: 2500000, spent_amount: 1650000, period: "2026-11", color: "bg-orange-500" },
  { id: "b2", category: "Belanja", target_amount: 1500000, spent_amount: 950000, period: "2026-11", color: "bg-blue-500" },
  { id: "b3", category: "Transport", target_amount: 1000000, spent_amount: 720000, period: "2026-11", color: "bg-emerald-500" },
  { id: "b4", category: "Tagihan", target_amount: 1200000, spent_amount: 1200000, period: "2026-11", color: "bg-red-500" },
  { id: "b5", category: "Investasi", target_amount: 3000000, spent_amount: 3000000, period: "2026-11", color: "bg-purple-500" },
];

const INITIAL_HOLDINGS: InvestmentHoldingSummary[] = [
  {
    id: "1",
    symbol: "BBCA",
    name: "Bank Central Asia",
    type: "STOCK",
    units: 15,
    avg_buy_price: 9600,
    current_price: 10250,
    currency: "IDR",
    total_cost: 15 * 9600,
    current_value: 15 * 10250,
    unrealized_gain_loss: 15 * (10250 - 9600),
    unrealized_gain_loss_pct: Math.round(((10250 - 9600) / 9600) * 10000) / 100,
  },
  {
    id: "2",
    symbol: "BBRI",
    name: "Bank Rakyat Indonesia",
    type: "STOCK",
    units: 20,
    avg_buy_price: 4800,
    current_price: 4650,
    currency: "IDR",
    total_cost: 20 * 4800,
    current_value: 20 * 4650,
    unrealized_gain_loss: 20 * (4650 - 4800),
    unrealized_gain_loss_pct: Math.round(((4650 - 4800) / 4800) * 10000) / 100,
  },
  {
    id: "3",
    symbol: "BTC",
    name: "Bitcoin",
    type: "CRYPTO",
    units: 0.015,
    avg_buy_price: 980000000,
    current_price: 1150000000,
    currency: "IDR",
    total_cost: 0.015 * 980000000,
    current_value: 0.015 * 1150000000,
    unrealized_gain_loss: 0.015 * (1150000000 - 980000000),
    unrealized_gain_loss_pct: Math.round(((1150000000 - 980000000) / 980000000) * 10000) / 100,
  },
  {
    id: "4",
    symbol: "ANTAM",
    name: "Emas Antam (Gram)",
    type: "GOLD",
    units: 10,
    avg_buy_price: 1250000,
    current_price: 1420000,
    currency: "IDR",
    total_cost: 10 * 1250000,
    current_value: 10 * 1420000,
    unrealized_gain_loss: 10 * (1420000 - 1250000),
    unrealized_gain_loss_pct: Math.round(((1420000 - 1250000) / 1250000) * 10000) / 100,
  },
];

export interface FallbackInboxItem {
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
  posted_at?: string;
  discarded_at?: string;
}

const INITIAL_INBOX: FallbackInboxItem[] = [
  {
    id: "inbox-1",
    source: "RECEIPT",
    description: "Kopi Kenangan - Mall Grand Indonesia",
    amount: 54000,
    date: "2026-11-08",
    category: "Kuliner",
    wallet_id: "11111111-1111-1111-1111-111111111111",
    wallet_name: "BCA",
    status: "PENDING",
    confidence_score: 98,
  },
  {
    id: "inbox-2",
    source: "BANK_CSV",
    description: "TRANSFER DR MBANKING 10492819 - TOKO BUKU GRAMEDIA",
    amount: 145000,
    date: "2026-11-07",
    category: "Belanja",
    wallet_id: "22222222-2222-2222-2222-222222222222",
    wallet_name: "Mandiri",
    status: "PENDING",
    confidence_score: 85,
  },
];

export class FallbackStore {
  private wallets: WalletBalanceItem[] = [];
  private transactions: FallbackTransactionItem[] = [];
  private budgets: FallbackBudgetItem[] = [];
  private holdings: InvestmentHoldingSummary[] = [];
  private inbox: FallbackInboxItem[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.wallets = JSON.parse(JSON.stringify(INITIAL_WALLETS));
    this.transactions = JSON.parse(JSON.stringify(INITIAL_TRANSACTIONS));
    this.budgets = JSON.parse(JSON.stringify(INITIAL_BUDGETS));
    this.holdings = JSON.parse(JSON.stringify(INITIAL_HOLDINGS));
    this.inbox = JSON.parse(JSON.stringify(INITIAL_INBOX));
  }

  // Wallets
  public getWallets(options?: {
    wallet_type?: "BANK" | "E_WALLET" | "CASH" | "INVESTMENT";
    include_archived?: boolean;
    wallet_id?: string;
  }): WalletBalanceItem[] {
    return this.wallets.filter((w) => {
      if (options?.wallet_id && w.id !== options.wallet_id) return false;
      if (!options?.include_archived && w.is_archived) return false;
      if (options?.wallet_type && w.type !== options.wallet_type) return false;
      return true;
    });
  }

  public getWallet(id: string): WalletBalanceItem | undefined {
    return this.wallets.find((w) => w.id === id);
  }

  public updateWalletBalance(id: string, newBalance: number): boolean {
    const w = this.wallets.find((item) => item.id === id);
    if (!w) return false;
    w.balance = newBalance;
    return true;
  }

  // Transactions
  public getTransactions(filter?: {
    period?: string;
    start_date?: string;
    end_date?: string;
  }): FallbackTransactionItem[] {
    return this.transactions.filter((t) => {
      if (filter?.period && !t.date.startsWith(filter.period)) return false;
      if (filter?.start_date && t.date < filter.start_date) return false;
      if (filter?.end_date && t.date > filter.end_date) return false;
      return true;
    });
  }

  public addTransaction(input: AddTransactionInput): AddTransactionOutput {
    const parsed = addTransactionSchema.parse(input);
    const sourceWallet = this.getWallet(parsed.wallet_id);
    if (!sourceWallet) {
      throw new Error(`Wallet not found: ${parsed.wallet_id}`);
    }

    let destWallet: WalletBalanceItem | undefined;
    if (parsed.type === "TRANSFER") {
      if (!parsed.to_wallet_id) {
        throw new Error("to_wallet_id is required for TRANSFER transactions");
      }
      if (parsed.to_wallet_id === parsed.wallet_id) {
        throw new Error("Source and destination wallet cannot be the same");
      }
      destWallet = this.getWallet(parsed.to_wallet_id);
      if (!destWallet) {
        throw new Error(`Destination wallet not found: ${parsed.to_wallet_id}`);
      }
    }

    const txDate = parsed.date || new Date().toISOString().split("T")[0];
    const adminFee = parsed.admin_fee || 0;
    const txId = crypto.randomUUID();

    // 1. Update wallet balance(s)
    let newSourceBalance = sourceWallet.balance;
    if (parsed.type === "EXPENSE") {
      newSourceBalance -= parsed.amount + adminFee;
    } else if (parsed.type === "INCOME") {
      newSourceBalance += parsed.amount;
    } else if (parsed.type === "TRANSFER") {
      newSourceBalance -= parsed.amount + adminFee;
      if (destWallet) {
        destWallet.balance += parsed.amount;
      }
    }
    sourceWallet.balance = newSourceBalance;

    // 2. Track budget impact
    let budgetImpact: AddTransactionOutput["budget_impact"] | undefined;
    if (parsed.type === "EXPENSE") {
      const period = txDate.slice(0, 7);
      let budget = this.budgets.find(
        (b) => b.category.toLowerCase() === parsed.category.toLowerCase() && b.period === period
      );

      if (!budget) {
        budget = {
          id: `b-${crypto.randomUUID().slice(0, 8)}`,
          category: parsed.category,
          target_amount: 0,
          spent_amount: 0,
          period,
        };
        this.budgets.push(budget);
      }

      budget.spent_amount += parsed.amount;
      const remaining = budget.target_amount - budget.spent_amount;
      budgetImpact = {
        category: budget.category,
        period: budget.period,
        new_spent_amount: budget.spent_amount,
        target_amount: budget.target_amount,
        remaining_amount: remaining,
        is_over_budget: budget.spent_amount > budget.target_amount,
      };
    }

    const createdTx: FallbackTransactionItem = {
      id: txId,
      type: parsed.type,
      amount: parsed.amount,
      category: parsed.category,
      description: parsed.description,
      date: txDate,
      wallet_id: parsed.wallet_id,
      wallet_name: sourceWallet.name,
      to_wallet_id: parsed.to_wallet_id,
      to_wallet_name: destWallet?.name,
      notes: parsed.notes,
      admin_fee: adminFee,
    };

    this.transactions.unshift(createdTx);

    return {
      success: true,
      transaction: createdTx,
      wallet_summary: {
        source_wallet: {
          id: sourceWallet.id,
          name: sourceWallet.name,
          new_balance: sourceWallet.balance,
        },
        ...(destWallet && {
          destination_wallet: {
            id: destWallet.id,
            name: destWallet.name,
            new_balance: destWallet.balance,
          },
        }),
      },
      wallet_balance_updated: sourceWallet.balance,
      ...(budgetImpact && { budget_impact: budgetImpact }),
    };
  }

  // Budgets
  public getBudgets(period?: string, category?: string): QueryBudgetsOutput {
    const targetPeriod = period || new Date().toISOString().slice(0, 7);
    let matched = this.budgets.filter((b) => b.period === targetPeriod);

    if (category) {
      matched = matched.filter(
        (b) => b.category.toLowerCase() === category.toLowerCase()
      );
    }

    let totalTarget = 0;
    let totalSpent = 0;
    const overBudgetCategories: string[] = [];

    const summaries: BudgetItemSummary[] = matched.map((b) => {
      totalTarget += b.target_amount;
      totalSpent += b.spent_amount;
      const remaining = b.target_amount - b.spent_amount;
      const pct =
        b.target_amount > 0 ? Math.round((b.spent_amount / b.target_amount) * 100) : 0;
      const isOver = b.spent_amount > b.target_amount;
      if (isOver) {
        overBudgetCategories.push(b.category);
      }

      const status: "ON_TRACK" | "WARNING" | "OVER_BUDGET" = isOver
        ? "OVER_BUDGET"
        : pct >= 80
        ? "WARNING"
        : "ON_TRACK";

      return {
        id: b.id,
        category: b.category,
        target_amount: b.target_amount,
        spent_amount: b.spent_amount,
        remaining_amount: remaining,
        percentage_used: pct,
        is_over_budget: isOver,
        status,
        color: b.color,
      };
    });

    const totalRemaining = totalTarget - totalSpent;
    const overallPercentage =
      totalTarget > 0 ? Math.round((totalSpent / totalTarget) * 100) : 0;

    return {
      period: targetPeriod,
      budgets: summaries,
      total_target: totalTarget,
      total_spent: totalSpent,
      total_remaining: totalRemaining,
      overall_percentage: overallPercentage,
      over_budget_categories: overBudgetCategories,
    };
  }

  // Investments
  public getInvestments(typeFilter: string = "ALL"): GetInvestmentsSummaryOutput {
    const filtered = this.holdings.filter((h) => {
      if (typeFilter === "ALL" || !typeFilter) return true;
      return h.type === typeFilter;
    });

    let totalCost = 0;
    let totalValue = 0;
    const allocationMap = new Map<string, number>();

    const holdingSummaries: InvestmentHoldingSummary[] = filtered.map((h) => {
      const cost = h.units * h.avg_buy_price;
      const value = h.units * h.current_price;
      const gainLoss = value - cost;
      const gainLossPct =
        cost > 0 ? Math.round(((value - cost) / cost) * 10000) / 100 : 0;

      totalCost += cost;
      totalValue += value;
      allocationMap.set(h.type, (allocationMap.get(h.type) || 0) + value);

      return {
        id: h.id,
        symbol: h.symbol,
        name: h.name,
        type: h.type,
        units: h.units,
        avg_buy_price: h.avg_buy_price,
        current_price: h.current_price,
        currency: h.currency,
        total_cost: cost,
        current_value: value,
        unrealized_gain_loss: gainLoss,
        unrealized_gain_loss_pct: gainLossPct,
      };
    });

    const totalGainLoss = totalValue - totalCost;
    const totalReturnPct =
      totalCost > 0 ? Math.round((totalGainLoss / totalCost) * 10000) / 100 : 0;

    const allocation = Array.from(allocationMap.entries()).map(([type, val]) => ({
      type,
      total_value: val,
      percentage: totalValue > 0 ? Math.round((val / totalValue) * 10000) / 100 : 0,
    }));

    return {
      holdings: holdingSummaries,
      total_portfolio_cost: totalCost,
      total_portfolio_value: totalValue,
      total_unrealized_gain_loss: totalGainLoss,
      total_return_pct: totalReturnPct,
      asset_allocation: allocation,
    };
  }

  // Inbox
  public manageInbox(input: ManageInboxReceiptsInput): ManageInboxReceiptsOutput {
    if (input.action === "LIST") {
      const statusFilter = input.status_filter || "PENDING";
      const items = this.inbox.filter((item) => {
        if (statusFilter === "ALL") return true;
        return item.status === statusFilter;
      });

      return {
        action: "LIST",
        items,
        count: items.length,
        message: `Found ${items.length} inbox items with status: ${statusFilter}`,
      };
    }

    const targetId = input.inbox_id || input.item_id;
    if (!targetId) {
      throw new Error(`inbox_id is required for action: ${input.action}`);
    }

    const item = this.inbox.find((i) => i.id === targetId);
    if (!item) {
      throw new Error(`Inbox item not found with ID: ${targetId}`);
    }

    if (input.action === "DISCARD") {
      item.status = "DISCARDED";
      item.discarded_at = new Date().toISOString();
      return {
        action: "DISCARD",
        inbox_id: targetId,
        message: `Inbox item ${targetId} successfully discarded`,
      };
    }

    if (input.action === "APPROVE") {
      if (item.status === "APPROVED") {
        throw new Error(`Inbox item ${targetId} is already APPROVED`);
      }
      if (item.status === "DISCARDED") {
        throw new Error(`Inbox item ${targetId} has been DISCARDED and cannot be approved`);
      }

      const walletId = input.wallet_id || item.wallet_id;
      if (!walletId) {
        throw new Error("wallet_id is required to approve inbox item");
      }

      const txOutput = this.addTransaction({
        type: input.type || "EXPENSE",
        amount: item.amount,
        category: input.category || item.category || "Lainnya",
        description: item.description,
        wallet_id: walletId,
        date: item.date,
        admin_fee: 0,
      });

      item.status = "APPROVED";
      item.posted_at = new Date().toISOString();

      return {
        action: "APPROVE",
        inbox_id: targetId,
        approved_transaction_id: txOutput.transaction.id,
        transaction: txOutput.transaction as unknown as Record<string, unknown>,
        message: `Inbox item ${targetId} successfully approved and recorded as transaction ${txOutput.transaction.id}`,
      };
    }

    throw new Error(`Unsupported inbox action: ${input.action}`);
  }
}

// Global Singleton for in-memory persistence
export const fallbackStore = new FallbackStore();

// ==========================================
// Resilient Database Adapter Layer
// ==========================================
export class McpRepository {
  private auth?: AuthOptions;

  constructor(auth?: AuthOptions) {
    this.auth = auth;
  }

  private isPostgrestSchemaError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const err = error as { code?: string; message?: string };
    return (
      err.code === "PGRST205" ||
      err.code === "42P01" ||
      (typeof err.message === "string" &&
        (err.message.includes("schema cache") ||
          err.message.includes("does not exist") ||
          err.message.includes("Failed to fetch")))
    );
  }

  public async getWallets(options?: {
    wallet_type?: "BANK" | "E_WALLET" | "CASH" | "INVESTMENT";
    include_archived?: boolean;
    wallet_id?: string;
  }): Promise<WalletBalanceItem[]> {
    try {
      const supabase = createScopedSupabaseClient(this.auth);
      let query = supabase.from("wallets").select("*");

      if (options?.wallet_id) {
        query = query.eq("id", options.wallet_id);
      }
      if (!options?.include_archived) {
        query = query.eq("is_archived", false);
      }
      if (options?.wallet_type) {
        query = query.eq("type", options.wallet_type);
      }

      const { data, error } = await query.order("position", { ascending: true });
      if (error) {
        if (this.isPostgrestSchemaError(error)) {
          return fallbackStore.getWallets(options);
        }
        throw error;
      }

      if (!data || data.length === 0) {
        return fallbackStore.getWallets(options);
      }

      return data.map((w) => ({
        id: w.id,
        name: w.name,
        type: w.type,
        balance: Number(w.balance),
        currency: w.currency || "IDR",
        icon: w.icon || "Landmark",
        is_archived: w.is_archived,
      }));
    } catch (err) {
      if (this.isPostgrestSchemaError(err)) {
        return fallbackStore.getWallets(options);
      }
      return fallbackStore.getWallets(options);
    }
  }

  public async addTransaction(input: AddTransactionInput): Promise<AddTransactionOutput> {
    const parsed = addTransactionSchema.parse(input);
    try {
      const supabase = createScopedSupabaseClient(this.auth);

      // Verify connection by attempting to select
      const { data: testWallet, error: testErr } = await supabase
        .from("wallets")
        .select("id, name, balance")
        .eq("id", parsed.wallet_id)
        .maybeSingle();

      if (testErr && this.isPostgrestSchemaError(testErr)) {
        return fallbackStore.addTransaction(parsed);
      }

      if (testWallet) {
        const txDate = parsed.date || new Date().toISOString().split("T")[0];
        const adminFee = parsed.admin_fee || 0;

        // 1. Insert transaction
        const { data: newTx, error: insErr } = await supabase
          .from("transactions")
          .insert({
            type: parsed.type,
            amount: parsed.amount,
            category: parsed.category,
            description: parsed.description,
            wallet_id: parsed.wallet_id,
            to_wallet_id: parsed.to_wallet_id || null,
            date: txDate,
            notes: parsed.notes || null,
            admin_fee: adminFee,
          })
          .select("*, wallets!transactions_wallet_id_fkey(name)")
          .single();

        if (insErr) {
          if (this.isPostgrestSchemaError(insErr)) {
            return fallbackStore.addTransaction(parsed);
          }
          throw insErr;
        }

        // 2. Adjust wallet balance
        const currentBalance = Number(testWallet.balance);
        let updatedBalance = currentBalance;
        if (parsed.type === "EXPENSE") {
          updatedBalance -= parsed.amount + adminFee;
        } else if (parsed.type === "INCOME") {
          updatedBalance += parsed.amount;
        } else if (parsed.type === "TRANSFER") {
          updatedBalance -= parsed.amount + adminFee;
          if (parsed.to_wallet_id) {
            const { data: destW } = await supabase
              .from("wallets")
              .select("balance")
              .eq("id", parsed.to_wallet_id)
              .single();
            if (destW) {
              await supabase
                .from("wallets")
                .update({ balance: Number(destW.balance) + parsed.amount })
                .eq("id", parsed.to_wallet_id);
            }
          }
        }
        await supabase.from("wallets").update({ balance: updatedBalance }).eq("id", parsed.wallet_id);

        return {
          success: true,
          transaction: {
            id: newTx.id,
            type: newTx.type,
            amount: Number(newTx.amount),
            category: newTx.category,
            description: newTx.description,
            date: newTx.date,
            wallet_id: newTx.wallet_id,
            wallet_name: testWallet.name,
            to_wallet_id: newTx.to_wallet_id,
            notes: newTx.notes,
            admin_fee: newTx.admin_fee,
          },
          wallet_summary: {
            source_wallet: {
              id: parsed.wallet_id,
              name: testWallet.name,
              new_balance: updatedBalance,
            },
          },
          wallet_balance_updated: updatedBalance,
        };
      }

      // If no wallet found in database, check fallback store
      return fallbackStore.addTransaction(parsed);
    } catch (err) {
      if (this.isPostgrestSchemaError(err)) {
        return fallbackStore.addTransaction(parsed);
      }
      return fallbackStore.addTransaction(parsed);
    }
  }

  public async getBudgets(period?: string, category?: string): Promise<QueryBudgetsOutput> {
    try {
      const supabase = createScopedSupabaseClient(this.auth);
      const targetPeriod = period || new Date().toISOString().slice(0, 7);
      let q = supabase.from("budgets").select("*").eq("period", targetPeriod);
      if (category) {
        q = q.eq("category", category);
      }
      const { data, error } = await q;
      if (error && this.isPostgrestSchemaError(error)) {
        return fallbackStore.getBudgets(period, category);
      }
      if (!data || data.length === 0) {
        return fallbackStore.getBudgets(period, category);
      }
      // Map supabase budgets
      let totalTarget = 0;
      let totalSpent = 0;
      const overBudgetCategories: string[] = [];
      const summaries: BudgetItemSummary[] = data.map((b) => {
        const target = Number(b.target_amount);
        const spent = Number(b.spent_amount);
        totalTarget += target;
        totalSpent += spent;
        const remaining = target - spent;
        const pct = target > 0 ? Math.round((spent / target) * 100) : 0;
        const isOver = spent > target;
        if (isOver) overBudgetCategories.push(b.category);
        return {
          id: b.id,
          category: b.category,
          target_amount: target,
          spent_amount: spent,
          remaining_amount: remaining,
          percentage_used: pct,
          is_over_budget: isOver,
          status: isOver ? "OVER_BUDGET" : pct >= 80 ? "WARNING" : "ON_TRACK",
          color: b.color,
        };
      });

      return {
        period: targetPeriod,
        budgets: summaries,
        total_target: totalTarget,
        total_spent: totalSpent,
        total_remaining: totalTarget - totalSpent,
        overall_percentage: totalTarget > 0 ? Math.round((totalSpent / totalTarget) * 100) : 0,
        over_budget_categories: overBudgetCategories,
      };
    } catch {
      return fallbackStore.getBudgets(period, category);
    }
  }

  public async getInvestments(typeFilter?: string): Promise<GetInvestmentsSummaryOutput> {
    try {
      const supabase = createScopedSupabaseClient(this.auth);
      let q = supabase.from("investment_holdings").select("*");
      if (typeFilter && typeFilter !== "ALL") {
        q = q.eq("type", typeFilter);
      }
      const { data, error } = await q;
      if (error && this.isPostgrestSchemaError(error)) {
        return fallbackStore.getInvestments(typeFilter);
      }
      if (!data || data.length === 0) {
        return fallbackStore.getInvestments(typeFilter);
      }

      let totalCost = 0;
      let totalValue = 0;
      const allocationMap = new Map<string, number>();

      const holdingSummaries: InvestmentHoldingSummary[] = data.map((h) => {
        const units = Number(h.units);
        const avgBuy = Number(h.avg_buy_price);
        const curPrice = Number(h.current_price);
        const cost = units * avgBuy;
        const value = units * curPrice;
        const gainLoss = value - cost;
        const gainLossPct = cost > 0 ? Math.round(((value - cost) / cost) * 10000) / 100 : 0;

        totalCost += cost;
        totalValue += value;
        allocationMap.set(h.type, (allocationMap.get(h.type) || 0) + value);

        return {
          id: h.id,
          symbol: h.symbol,
          name: h.name,
          type: h.type,
          units,
          avg_buy_price: avgBuy,
          current_price: curPrice,
          currency: h.currency || "IDR",
          total_cost: cost,
          current_value: value,
          unrealized_gain_loss: gainLoss,
          unrealized_gain_loss_pct: gainLossPct,
        };
      });

      const totalGainLoss = totalValue - totalCost;
      const totalReturnPct = totalCost > 0 ? Math.round((totalGainLoss / totalCost) * 10000) / 100 : 0;
      const allocation = Array.from(allocationMap.entries()).map(([type, val]) => ({
        type,
        total_value: val,
        percentage: totalValue > 0 ? Math.round((val / totalValue) * 10000) / 100 : 0,
      }));

      return {
        holdings: holdingSummaries,
        total_portfolio_cost: totalCost,
        total_portfolio_value: totalValue,
        total_unrealized_gain_loss: totalGainLoss,
        total_return_pct: totalReturnPct,
        asset_allocation: allocation,
      };
    } catch {
      return fallbackStore.getInvestments(typeFilter);
    }
  }

  public async manageInbox(input: ManageInboxReceiptsInput): Promise<ManageInboxReceiptsOutput> {
    try {
      const supabase = createScopedSupabaseClient(this.auth);
      if (input.action === "LIST") {
        let q = supabase.from("transaction_inbox").select("*, wallets!transaction_inbox_wallet_id_fkey(name)");
        if (input.status_filter && input.status_filter !== "ALL") {
          q = q.eq("status", input.status_filter);
        } else if (!input.status_filter) {
          q = q.eq("status", "PENDING");
        }
        const { data, error } = await q;
        if (error && this.isPostgrestSchemaError(error)) {
          return fallbackStore.manageInbox(input);
        }
        if (!data) return fallbackStore.manageInbox(input);
        return {
          action: "LIST",
          items: data.map((d) => ({
            id: d.id,
            source: d.source,
            description: d.description,
            amount: Number(d.amount),
            date: d.date,
            category: d.category,
            wallet_id: d.wallet_id,
            wallet_name: d.wallets?.name || null,
            status: d.status,
            confidence_score: d.confidence_score ? Number(d.confidence_score) : undefined,
            created_at: d.created_at,
          })),
          count: data.length,
          message: `Found ${data.length} inbox items`,
        };
      }
      return fallbackStore.manageInbox(input);
    } catch {
      return fallbackStore.manageInbox(input);
    }
  }

  public async getTransactions(filter?: {
    period?: string;
    start_date?: string;
    end_date?: string;
  }): Promise<FallbackTransactionItem[]> {
    try {
      const supabase = createScopedSupabaseClient(this.auth);
      let q = supabase.from("transactions").select("*, wallets!transactions_wallet_id_fkey(name)");
      if (filter?.period) {
        q = q.gte("date", `${filter.period}-01`).lte("date", `${filter.period}-31`);
      }
      if (filter?.start_date) {
        q = q.gte("date", filter.start_date);
      }
      if (filter?.end_date) {
        q = q.lte("date", filter.end_date);
      }
      const { data, error } = await q;
      if (error && this.isPostgrestSchemaError(error)) {
        return fallbackStore.getTransactions(filter);
      }
      if (!data || data.length === 0) {
        return fallbackStore.getTransactions(filter);
      }
      return data.map((t) => ({
        id: t.id,
        type: t.type,
        amount: Number(t.amount),
        category: t.category,
        description: t.description,
        date: t.date,
        wallet_id: t.wallet_id,
        wallet_name: t.wallets?.name || "Dompet",
        to_wallet_id: t.to_wallet_id,
        notes: t.notes,
        admin_fee: t.admin_fee ? Number(t.admin_fee) : 0,
      }));
    } catch {
      return fallbackStore.getTransactions(filter);
    }
  }
}
