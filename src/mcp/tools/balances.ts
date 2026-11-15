import { checkBalancesSchema, formatToolResult, formatToolError, type McpToolResponse, type CheckBalancesInput } from "../types";
import { McpRepository, type AuthOptions } from "../client";

export async function handleCheckBalances(
  args: unknown,
  auth?: AuthOptions
): Promise<McpToolResponse> {
  try {
    const input: CheckBalancesInput = checkBalancesSchema.parse(args || {});
    const repo = new McpRepository(auth);
    const wallets = await repo.getWallets({
      wallet_type: input.wallet_type,
      include_archived: input.include_archived,
      wallet_id: input.wallet_id,
    });

    if (input.wallet_id && wallets.length === 0) {
      return formatToolError(`Wallet not found with ID: ${input.wallet_id}`);
    }

    let totalBalance = 0;
    const byType: Record<string, number> = {
      BANK: 0,
      E_WALLET: 0,
      CASH: 0,
      INVESTMENT: 0,
    };

    for (const w of wallets) {
      totalBalance += w.balance;
      byType[w.type] = (byType[w.type] || 0) + w.balance;
    }

    const result = {
      wallets,
      total_balance: totalBalance,
      by_type: byType,
      wallet_count: wallets.length,
      currency: "IDR",
    };

    return formatToolResult(result);
  } catch (err) {
    return formatToolError(err);
  }
}
