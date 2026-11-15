import { describe, it, expect, beforeEach } from "bun:test";
import {
  handleCheckBalances,
  handleAddTransaction,
  handleQueryBudgets,
  handleGetInvestmentsSummary,
  handleManageInboxReceipts,
  handleGenerateFinancialReport,
} from "@/mcp/tools";
import { fallbackStore } from "@/mcp/client";

function parseResult<T = any>(res: { content: Array<{ type: string; text: string }>; isError?: boolean }): T {
  expect(res.content).toBeDefined();
  expect(res.content.length).toBeGreaterThan(0);
  expect(res.content[0].type).toBe("text");
  return JSON.parse(res.content[0].text);
}

// LIVE-DB suite: writes to the real database. Never run casually; opt in with RUN_LIVE_DB_TESTS=1.
const liveDescribe = process.env.RUN_LIVE_DB_TESTS === "1" ? describe : describe.skip;
liveDescribe("MCP Financial Tools Suite", () => {
  beforeEach(() => {
    // Reset fallback store to baseline state before each test for independence
    fallbackStore.reset();
  });

  describe("Tool 1: check_balances", () => {
    it("returns complete wallet list, total balance, and categorical breakdown", async () => {
      const res = await handleCheckBalances({});
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(Array.isArray(data.wallets)).toBe(true);
      expect(data.wallets.length).toBe(4);
      expect(data.total_balance).toBe(24000000); // 14.5M + 8.25M + 750k + 500k
      expect(data.currency).toBe("IDR");

      // Categorized by type
      expect(data.by_type).toBeDefined();
      expect(data.by_type.BANK).toBe(22750000);
      expect(data.by_type.E_WALLET).toBe(750000);
      expect(data.by_type.CASH).toBe(500000);
    });

    it("filters wallets by wallet_type (e.g. BANK)", async () => {
      const res = await handleCheckBalances({ wallet_type: "BANK" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.wallets.length).toBe(2);
      expect(data.wallets.every((w: any) => w.type === "BANK")).toBe(true);
      expect(data.total_balance).toBe(22750000);
    });

    it("filters wallets by wallet_type E_WALLET", async () => {
      const res = await handleCheckBalances({ wallet_type: "E_WALLET" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.wallets.length).toBe(1);
      expect(data.wallets[0].name).toBe("GoPay");
      expect(data.wallets[0].balance).toBe(750000);
    });

    it("inspects a specific wallet by ID", async () => {
      const res = await handleCheckBalances({
        wallet_id: "11111111-1111-1111-1111-111111111111",
      });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.wallets.length).toBe(1);
      expect(data.wallets[0].name).toBe("BCA");
      expect(data.wallets[0].balance).toBe(14500000);
    });

    it("returns structured error when wallet_id does not exist", async () => {
      const res = await handleCheckBalances({
        wallet_id: "00000000-0000-0000-0000-000000000000",
      });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("Wallet not found with ID");
    });
  });

  describe("Tool 2: add_transaction", () => {
    const bcaWalletId = "11111111-1111-1111-1111-111111111111";
    const mandiriWalletId = "22222222-2222-2222-2222-222222222222";

    it("creates an EXPENSE transaction, updates wallet balance and budget spent", async () => {
      const initialBca = 14500000;
      const expenseAmount = 75000;

      const res = await handleAddTransaction({
        type: "EXPENSE",
        amount: expenseAmount,
        category: "Kuliner",
        description: "Makan Siang Nasi Padang",
        wallet_id: bcaWalletId,
        date: "2026-11-09",
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);

      expect(data.success).toBe(true);
      expect(data.transaction).toBeDefined();
      expect(data.transaction.type).toBe("EXPENSE");
      expect(data.transaction.amount).toBe(expenseAmount);
      expect(data.transaction.category).toBe("Kuliner");
      expect(data.wallet_balance_updated).toBe(initialBca - expenseAmount);

      // Verify wallet balance state was mutated
      const balanceCheck = parseResult(await handleCheckBalances({ wallet_id: bcaWalletId }));
      expect(balanceCheck.wallets[0].balance).toBe(initialBca - expenseAmount);

      // Verify budget impact was recorded
      expect(data.budget_impact).toBeDefined();
      expect(data.budget_impact.category).toBe("Kuliner");
      expect(data.budget_impact.new_spent_amount).toBeGreaterThanOrEqual(expenseAmount);
    });

    it("creates an INCOME transaction and increases wallet balance", async () => {
      const initialBca = 14500000;
      const incomeAmount = 5000000;

      const res = await handleAddTransaction({
        type: "INCOME",
        amount: incomeAmount,
        category: "Pendapatan",
        description: "Gaji Freelance Project",
        wallet_id: bcaWalletId,
        date: "2026-11-09",
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);

      expect(data.success).toBe(true);
      expect(data.transaction.type).toBe("INCOME");
      expect(data.transaction.amount).toBe(incomeAmount);
      expect(data.wallet_balance_updated).toBe(initialBca + incomeAmount);

      const balanceCheck = parseResult(await handleCheckBalances({ wallet_id: bcaWalletId }));
      expect(balanceCheck.wallets[0].balance).toBe(initialBca + incomeAmount);
    });

    it("creates a TRANSFER transaction between source and destination wallets with admin fee", async () => {
      const initialBca = 14500000;
      const initialMandiri = 8250000;
      const transferAmount = 1000000;
      const adminFee = 6500;

      const res = await handleAddTransaction({
        type: "TRANSFER",
        amount: transferAmount,
        category: "Transfer",
        description: "Transfer Antar Bank BCA ke Mandiri",
        wallet_id: bcaWalletId,
        to_wallet_id: mandiriWalletId,
        admin_fee: adminFee,
        date: "2026-11-09",
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);

      expect(data.success).toBe(true);
      expect(data.transaction.type).toBe("TRANSFER");
      expect(data.wallet_summary.source_wallet.new_balance).toBe(initialBca - (transferAmount + adminFee));
      expect(data.wallet_summary.destination_wallet?.new_balance).toBe(initialMandiri + transferAmount);

      // Verify balances in both wallets
      const bcaCheck = parseResult(await handleCheckBalances({ wallet_id: bcaWalletId }));
      expect(bcaCheck.wallets[0].balance).toBe(initialBca - (transferAmount + adminFee));

      const mandiriCheck = parseResult(await handleCheckBalances({ wallet_id: mandiriWalletId }));
      expect(mandiriCheck.wallets[0].balance).toBe(initialMandiri + transferAmount);
    });

    it("rejects TRANSFER when to_wallet_id is missing", async () => {
      const res = await handleAddTransaction({
        type: "TRANSFER",
        amount: 500000,
        category: "Transfer",
        description: "Missing destination wallet",
        wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("to_wallet_id is required");
    });

    it("rejects TRANSFER when source and destination wallets are identical", async () => {
      const res = await handleAddTransaction({
        type: "TRANSFER",
        amount: 500000,
        category: "Transfer",
        description: "Same source and dest",
        wallet_id: bcaWalletId,
        to_wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("cannot be the same");
    });

    it("rejects transaction with negative or zero amount", async () => {
      const res = await handleAddTransaction({
        type: "EXPENSE",
        amount: -50000,
        category: "Kuliner",
        description: "Invalid amount",
        wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toMatch(/greater than zero|positive/i);
    });

    it("rejects transaction when wallet_id does not exist", async () => {
      const res = await handleAddTransaction({
        type: "EXPENSE",
        amount: 50000,
        category: "Kuliner",
        description: "Non-existent wallet",
        wallet_id: "00000000-0000-0000-0000-000000000000",
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("Wallet not found");
    });
  });

  describe("Tool 3: query_budgets", () => {
    it("returns budget targets, spent amounts, percentages, and over-budget status for a period", async () => {
      const res = await handleQueryBudgets({ period: "2026-11" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.period).toBe("2026-11");
      expect(Array.isArray(data.budgets)).toBe(true);
      expect(data.budgets.length).toBeGreaterThan(0);

      // Check fields for each budget item
      const item = data.budgets[0];
      expect(item.category).toBeDefined();
      expect(typeof item.target_amount).toBe("number");
      expect(typeof item.spent_amount).toBe("number");
      expect(typeof item.remaining_amount).toBe("number");
      expect(typeof item.percentage_used).toBe("number");
      expect(typeof item.is_over_budget).toBe("boolean");
      expect(["ON_TRACK", "WARNING", "OVER_BUDGET"]).toContain(item.status);

      // Overall totals
      expect(data.total_target).toBeGreaterThan(0);
      expect(typeof data.total_spent).toBe("number");
      expect(typeof data.total_remaining).toBe("number");
      expect(Array.isArray(data.over_budget_categories)).toBe(true);
    });

    it("filters budgets by category name", async () => {
      const res = await handleQueryBudgets({ period: "2026-11", category: "Kuliner" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.budgets.length).toBe(1);
      expect(data.budgets[0].category).toBe("Kuliner");
    });

    it("detects over-budget status when spending exceeds target", async () => {
      // Intentionally add large expense to exceed Kuliner budget (target is 2.5M)
      await handleAddTransaction({
        type: "EXPENSE",
        amount: 3000000,
        category: "Kuliner",
        description: "Fine Dining",
        wallet_id: "11111111-1111-1111-1111-111111111111",
        date: "2026-11-09",
      });

      const res = await handleQueryBudgets({ period: "2026-11", category: "Kuliner" });
      const data = parseResult(res);

      expect(data.budgets[0].is_over_budget).toBe(true);
      expect(data.budgets[0].status).toBe("OVER_BUDGET");
      expect(data.budgets[0].remaining_amount).toBeLessThan(0);
      expect(data.over_budget_categories).toContain("Kuliner");
    }, 15000);

    it("returns error for invalid period format", async () => {
      const res = await handleQueryBudgets({ period: "invalid-period-format" });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toMatch(/YYYY-MM/i);
    });
  });

  describe("Tool 4: get_investments_summary", () => {
    it("returns all portfolio holdings, cost basis, valuation, and asset allocation", async () => {
      const res = await handleGetInvestmentsSummary({ type: "ALL" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(Array.isArray(data.holdings)).toBe(true);
      expect(data.holdings.length).toBe(4); // BBCA, BBRI, BTC, ANTAM

      // Holding fields
      const holding = data.holdings[0];
      expect(holding.symbol).toBeDefined();
      expect(holding.name).toBeDefined();
      expect(typeof holding.units).toBe("number");
      expect(typeof holding.avg_buy_price).toBe("number");
      expect(typeof holding.current_price).toBe("number");
      expect(typeof holding.total_cost).toBe("number");
      expect(typeof holding.current_value).toBe("number");
      expect(typeof holding.unrealized_gain_loss).toBe("number");
      expect(typeof holding.unrealized_gain_loss_pct).toBe("number");

      // Portfolio Aggregates
      expect(data.total_portfolio_cost).toBeGreaterThan(0);
      expect(data.total_portfolio_value).toBeGreaterThan(0);
      expect(typeof data.total_unrealized_gain_loss).toBe("number");
      expect(typeof data.total_return_pct).toBe("number");

      // Asset Allocation
      expect(Array.isArray(data.asset_allocation)).toBe(true);
      expect(data.asset_allocation.length).toBeGreaterThan(0);
      const totalPct = data.asset_allocation.reduce((sum: number, a: any) => sum + a.percentage, 0);
      expect(totalPct).toBeGreaterThanOrEqual(99); // Rounding accounts for ~100%
    });

    it("filters investment holdings by asset type (e.g. STOCK)", async () => {
      const res = await handleGetInvestmentsSummary({ type: "STOCK" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.holdings.length).toBe(2); // BBCA and BBRI
      expect(data.holdings.every((h: any) => h.type === "STOCK")).toBe(true);
    });

    it("filters investment holdings by asset type (e.g. CRYPTO)", async () => {
      const res = await handleGetInvestmentsSummary({ type: "CRYPTO" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.holdings.length).toBe(1);
      expect(data.holdings[0].symbol).toBe("BTC");
    });

    it("returns error on invalid asset type filter", async () => {
      const res = await handleGetInvestmentsSummary({ type: "FOREX" as any });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toMatch(/invalid.*option|invalid.*value/i);
    });
  });

  describe("Tool 5: manage_inbox_receipts", () => {
    const bcaWalletId = "11111111-1111-1111-1111-111111111111";

    it("lists staged inbox items with PENDING status filter", async () => {
      const res = await handleManageInboxReceipts({ action: "LIST", status_filter: "PENDING" });
      expect(res.isError).toBeUndefined();

      const data = parseResult(res);
      expect(data.action).toBe("LIST");
      expect(Array.isArray(data.items)).toBe(true);
      expect(data.count).toBeGreaterThanOrEqual(2);
      expect(data.items.every((item: any) => item.status === "PENDING")).toBe(true);
    });

    it("approves an inbox receipt into a real transaction and updates wallet balance", async () => {
      const initialBca = 14500000;
      const receiptAmount = 54000;

      const res = await handleManageInboxReceipts({
        action: "APPROVE",
        inbox_id: "inbox-1",
        wallet_id: bcaWalletId,
        category: "Kuliner",
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);

      expect(data.action).toBe("APPROVE");
      expect(data.inbox_id).toBe("inbox-1");
      expect(data.approved_transaction_id).toBeDefined();

      // Check that receipt status changed to APPROVED
      const listRes = await handleManageInboxReceipts({ action: "LIST", status_filter: "ALL" });
      const listData = parseResult(listRes);
      const approvedItem = listData.items.find((i: any) => i.id === "inbox-1");
      expect(approvedItem?.status).toBe("APPROVED");

      // Verify wallet was charged
      const balanceCheck = parseResult(await handleCheckBalances({ wallet_id: bcaWalletId }));
      expect(balanceCheck.wallets[0].balance).toBe(initialBca - receiptAmount);
    });

    it("discards an inbox receipt", async () => {
      const res = await handleManageInboxReceipts({
        action: "DISCARD",
        inbox_id: "inbox-2",
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);
      expect(data.action).toBe("DISCARD");
      expect(data.inbox_id).toBe("inbox-2");

      // Verify item status is now DISCARDED
      const listRes = await handleManageInboxReceipts({ action: "LIST", status_filter: "ALL" });
      const listData = parseResult(listRes);
      const discardedItem = listData.items.find((i: any) => i.id === "inbox-2");
      expect(discardedItem?.status).toBe("DISCARDED");
    });

    it("rejects APPROVE when inbox_id is missing", async () => {
      const res = await handleManageInboxReceipts({
        action: "APPROVE",
        wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("inbox_id is required");
    });

    it("rejects APPROVE on already APPROVED inbox item", async () => {
      // First approval
      await handleManageInboxReceipts({
        action: "APPROVE",
        inbox_id: "inbox-1",
        wallet_id: bcaWalletId,
      });

      // Second approval attempt should fail cleanly
      const res = await handleManageInboxReceipts({
        action: "APPROVE",
        inbox_id: "inbox-1",
        wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("already APPROVED");
    });

    it("rejects APPROVE on a DISCARDED inbox item", async () => {
      await handleManageInboxReceipts({ action: "DISCARD", inbox_id: "inbox-2" });

      const res = await handleManageInboxReceipts({
        action: "APPROVE",
        inbox_id: "inbox-2",
        wallet_id: bcaWalletId,
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("has been DISCARDED");
    });
  });

  describe("Tool 6: generate_financial_report", () => {
    it("generates comprehensive financial report with cash flow, savings rate, breakdown, and health score", async () => {
      const res = await handleGenerateFinancialReport({
        period: "2026-11",
        include_health_score: true,
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);

      expect(data.period).toBe("2026-11");

      // 1. Cash flow
      expect(data.cashflow).toBeDefined();
      expect(typeof data.cashflow.income).toBe("number");
      expect(typeof data.cashflow.expense).toBe("number");
      expect(typeof data.cashflow.net_savings).toBe("number");
      expect(typeof data.cashflow.savings_rate_pct).toBe("number");

      // 2. Category breakdown
      expect(Array.isArray(data.category_breakdown)).toBe(true);
      if (data.category_breakdown.length > 0) {
        expect(data.category_breakdown[0].category).toBeDefined();
        expect(typeof data.category_breakdown[0].amount).toBe("number");
        expect(typeof data.category_breakdown[0].percentage).toBe("number");
      }

      // 3. Net worth
      expect(data.net_worth).toBeDefined();
      expect(data.net_worth.liquid_cash).toBe(24000000);
      expect(data.net_worth.investments_value).toBeGreaterThan(0);
      expect(data.net_worth.total_net_worth).toBe(
        data.net_worth.liquid_cash + data.net_worth.investments_value
      );

      // 4. Financial Health Score
      expect(data.financial_health).toBeDefined();
      expect(data.financial_health.score).toBeGreaterThanOrEqual(0);
      expect(data.financial_health.score).toBeLessThanOrEqual(100);
      expect(["EXCELLENT", "HEALTHY", "FAIR", "CRITICAL"]).toContain(data.financial_health.status);
      expect(typeof data.financial_health.summary).toBe("string");
    }, 15000);

    it("respects include_health_score: false flag", async () => {
      const res = await handleGenerateFinancialReport({
        period: "2026-11",
        include_health_score: false,
      });

      expect(res.isError).toBeUndefined();
      const data = parseResult(res);
      expect(data.financial_health).toBeUndefined();
    });

    it("returns error on invalid period format", async () => {
      const res = await handleGenerateFinancialReport({
        period: "invalid-date",
      });

      expect(res.isError).toBe(true);
      expect(res.content[0].text).toMatch(/YYYY-MM/i);
    });
  });

  describe("Error Handling Resilience Across All Tools", () => {
    it("never throws unhandled exceptions when passed invalid parameters", async () => {
      const tools = [
        () => handleCheckBalances({ wallet_type: "INVALID_WALLET" as any }),
        () => handleAddTransaction({ invalid: "payload" }),
        () => handleQueryBudgets({ period: 12345 as any }),
        () => handleGetInvestmentsSummary({ type: "UNKNOWN" as any }),
        () => handleManageInboxReceipts({ action: "INVALID_ACTION" as any }),
        () => handleGenerateFinancialReport({ period: {} as any }),
      ];

      for (const callTool of tools) {
        const res = await callTool();
        expect(res).toBeDefined();
        expect(res.isError).toBe(true);
        expect(res.content).toBeDefined();
        expect(res.content[0].type).toBe("text");
        expect(res.content[0].text.length).toBeGreaterThan(0);
      }
    });
  });
});
