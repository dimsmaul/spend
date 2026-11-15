import {
  generateFinancialReportSchema,
  formatToolResult,
  formatToolError,
  type McpToolResponse,
  type GenerateFinancialReportInput,
  type GenerateFinancialReportOutput,
  type CategoryBreakdownItem,
  type FinancialHealthScore,
} from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleGenerateFinancialReport(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: GenerateFinancialReportInput = generateFinancialReportSchema.parse(args || {});
    const period = input.period || new Date().toISOString().slice(0, 7);
    const repo = new McpRepository(auth);

    // Parallel fetch of underlying entities
    const [transactions, wallets, investments, budgets] = await Promise.all([
      repo.getTransactions({
        period,
        start_date: input.start_date,
        end_date: input.end_date,
      }),
      repo.getWallets({ include_archived: false }),
      repo.getInvestments("ALL"),
      repo.getBudgets(period),
    ]);

    // 1. Cashflow calculations
    let income = 0;
    let expense = 0;
    const categoryMap = new Map<string, number>();

    for (const t of transactions) {
      if (t.type === "INCOME") {
        income += t.amount;
      } else if (t.type === "EXPENSE") {
        expense += t.amount;
        categoryMap.set(t.category, (categoryMap.get(t.category) || 0) + t.amount);
      }
    }

    const netSavings = Math.max(0, income - expense);
    const savingsRatePct = income > 0 ? Math.round((netSavings / income) * 100) : 0;

    // 2. Category breakdown
    const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // 3. Net worth
    let liquidCash = 0;
    for (const w of wallets) {
      liquidCash += w.balance;
    }
    const investmentsValue = investments.total_portfolio_value;
    const totalNetWorth = liquidCash + investmentsValue;

    // 4. Financial Health Score
    let financialHealth: FinancialHealthScore | undefined;
    if (input.include_health_score !== false) {
      // Savings rate component (0 - 40 points)
      const savingsScore = Math.min(40, Math.round(savingsRatePct * 1.0));

      // Liquidity cushion component (0 - 35 points)
      const monthlyBurn = expense > 0 ? expense : 2500000;
      const cushionMonths = liquidCash / monthlyBurn;
      let liquidityScore = 20;
      if (cushionMonths >= 6) {
        liquidityScore = 35;
      } else if (cushionMonths >= 3) {
        liquidityScore = 25;
      } else {
        liquidityScore = Math.min(20, Math.round(cushionMonths * 6));
      }

      // Budget discipline component (0 - 25 points)
      const overBudgetCount = budgets.over_budget_categories.length;
      let budgetScore = 25;
      if (overBudgetCount === 1) {
        budgetScore = 18;
      } else if (overBudgetCount === 2) {
        budgetScore = 12;
      } else if (overBudgetCount > 2) {
        budgetScore = 5;
      }

      const overallScore = Math.min(100, Math.max(10, savingsScore + liquidityScore + budgetScore));
      const status: "EXCELLENT" | "HEALTHY" | "FAIR" | "CRITICAL" =
        overallScore >= 80
          ? "EXCELLENT"
          : overallScore >= 65
          ? "HEALTHY"
          : overallScore >= 50
          ? "FAIR"
          : "CRITICAL";

      financialHealth = {
        score: overallScore,
        status,
        savings_rate_score: savingsScore,
        liquidity_cushion_score: liquidityScore,
        budget_discipline_score: budgetScore,
        summary: `Financial health status: ${status} (${overallScore}/100). Savings rate is ${savingsRatePct}% with ${cushionMonths.toFixed(1)} months of emergency cash reserve.`,
      };
    }

    const output: GenerateFinancialReportOutput = {
      period,
      cashflow: {
        income,
        expense,
        net_savings: netSavings,
        savings_rate_pct: savingsRatePct,
      },
      category_breakdown: categoryBreakdown,
      net_worth: {
        liquid_cash: liquidCash,
        investments_value: investmentsValue,
        total_net_worth: totalNetWorth,
      },
      budget_summary: {
        total_target: budgets.total_target,
        total_spent: budgets.total_spent,
        over_budget_count: budgets.over_budget_categories.length,
      },
      ...(financialHealth && { financial_health: financialHealth }),
    };

    return formatToolResult(output);
  } catch (err) {
    return formatToolError(err);
  }
}
