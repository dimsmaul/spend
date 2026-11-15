import { queryBudgetsSchema, formatToolResult, formatToolError, type McpToolResponse, type QueryBudgetsInput } from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleQueryBudgets(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: QueryBudgetsInput = queryBudgetsSchema.parse(args || {});
    const repo = new McpRepository(auth);
    const result = await repo.getBudgets(input.period, input.category);

    return formatToolResult(result);
  } catch (err) {
    return formatToolError(err);
  }
}
