import { McpServer } from "@modelcontextprotocol/server";
import {
  checkBalancesShape,
  addTransactionShape,
  queryBudgetsShape,
  getInvestmentsSummaryShape,
  manageInboxReceiptsShape,
  generateFinancialReportShape,
  formatToolError,
  type McpToolResponse,
} from "./types";
import {
  handleCheckBalances,
  handleAddTransaction,
  handleQueryBudgets,
  handleGetInvestmentsSummary,
  handleManageInboxReceipts,
  handleGenerateFinancialReport,
} from "./tools";
import type { AuthOptions } from "./client";

export function createSpendMcpServer(auth?: AuthOptions): McpServer {
  const server = new McpServer({
    name: "spend-mcp",
    version: "1.0.0",
  });

  // Tool 1: check_balances
  server.registerTool(
    "check_balances",
    {
      description:
        "Check wallet balances, active accounts, and total liquid net worth.",
      inputSchema: checkBalancesShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleCheckBalances(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // Tool 2: add_transaction
  server.registerTool(
    "add_transaction",
    {
      description:
        "Record a new transaction (income, expense, or transfer), updating wallet balances and monthly budget spent amounts.",
      inputSchema: addTransactionShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleAddTransaction(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // Tool 3: query_budgets
  server.registerTool(
    "query_budgets",
    {
      description:
        "Query monthly budget targets, spending against target, remaining amount, and over-budget status.",
      inputSchema: queryBudgetsShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleQueryBudgets(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // Tool 4: get_investments_summary
  server.registerTool(
    "get_investments_summary",
    {
      description:
        "Retrieve investment portfolio holdings, current market value, total cost basis, and unrealized profit/loss.",
      inputSchema: getInvestmentsSummaryShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleGetInvestmentsSummary(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // Tool 5: manage_inbox_receipts
  server.registerTool(
    "manage_inbox_receipts",
    {
      description:
        "List staged receipt/inbox items, approve a staged receipt to record it as a transaction, or discard an unwanted receipt.",
      inputSchema: manageInboxReceiptsShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleManageInboxReceipts(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  // Tool 6: generate_financial_report
  server.registerTool(
    "generate_financial_report",
    {
      description:
        "Generate structured financial report evaluating cash flow (inflow, outflow, net savings, savings rate), expense breakdown, and health metrics.",
      inputSchema: generateFinancialReportShape,
    },
    async (args): Promise<McpToolResponse> => {
      try {
        return await handleGenerateFinancialReport(args, auth);
      } catch (err) {
        return formatToolError(err);
      }
    }
  );

  return server;
}
