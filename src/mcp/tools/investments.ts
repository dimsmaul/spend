import { getInvestmentsSummarySchema, formatToolResult, formatToolError, type McpToolResponse, type GetInvestmentsSummaryInput } from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleGetInvestmentsSummary(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: GetInvestmentsSummaryInput = getInvestmentsSummarySchema.parse(args || {});
    const repo = new McpRepository(auth);
    const result = await repo.getInvestments(input.type);

    return formatToolResult(result);
  } catch (err) {
    return formatToolError(err);
  }
}
