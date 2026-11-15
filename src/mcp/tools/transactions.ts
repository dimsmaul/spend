import { addTransactionSchema, formatToolResult, formatToolError, type McpToolResponse, type AddTransactionInput } from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleAddTransaction(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: AddTransactionInput = addTransactionSchema.parse(args);

    if (input.type === "TRANSFER" && !input.to_wallet_id) {
      return formatToolError("to_wallet_id is required for TRANSFER transactions.");
    }
    if (input.type === "TRANSFER" && input.to_wallet_id === input.wallet_id) {
      return formatToolError("Source and destination wallet cannot be the same.");
    }

    const repo = new McpRepository(auth);
    const result = await repo.addTransaction(input);

    return formatToolResult(result);
  } catch (err) {
    return formatToolError(err);
  }
}
