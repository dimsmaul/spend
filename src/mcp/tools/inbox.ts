import { manageInboxReceiptsSchema, formatToolResult, formatToolError, type McpToolResponse, type ManageInboxReceiptsInput } from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleManageInboxReceipts(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: ManageInboxReceiptsInput = manageInboxReceiptsSchema.parse(args || {});

    const targetId = input.inbox_id || input.item_id;
    if ((input.action === "APPROVE" || input.action === "DISCARD") && !targetId) {
      return formatToolError(`inbox_id is required for action: ${input.action}`);
    }

    const repo = new McpRepository(auth);
    const result = await repo.manageInbox(input);

    return formatToolResult(result);
  } catch (err) {
    return formatToolError(err);
  }
}
