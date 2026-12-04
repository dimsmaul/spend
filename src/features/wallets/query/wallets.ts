import { supabase } from "@/lib/supabase";
import type { Goal, Wallet, WalletType } from "@/types";
import { adjustNumeric, fail } from "@/lib/api/atomic";

export function isGoalConnectedToWallet(
  goal: Goal | null | undefined,
  wallet: Wallet | null | undefined
): boolean {
  if (!goal || !wallet) return false;
  if (Array.isArray(wallet.goal_ids) && wallet.goal_ids.includes(goal.id)) {
    return true;
  }
  return goal.wallet_id === wallet.id;
}

export function getConnectedGoalsForWallet(
  walletId: string,
  goals: Goal[],
  wallets: Wallet[] = []
): Goal[] {
  if (!walletId || !Array.isArray(goals)) return [];
  const wallet = wallets.find((w) => w.id === walletId);
  const seen = new Set<string>();

  return goals.filter((goal) => {
    if (!goal || !goal.id || seen.has(goal.id)) return false;
    const isConnected = wallet
      ? isGoalConnectedToWallet(goal, wallet)
      : goal.wallet_id === walletId;

    if (isConnected) {
      seen.add(goal.id);
      return true;
    }
    return false;
  });
}

// Map a DB row (snake_case) to the Wallet shape. account_number is the only DB column;
// accountNumber is a camelCase alias kept for existing UI/tests.
function mapWallet(row: any): Wallet {
  const accountNumber = row.account_number || undefined;
  return {
    id: row.id,
    name: row.name,
    type: row.type as WalletType,
    balance: Number(row.balance),
    currency: row.currency || "IDR",
    icon: row.icon || "Landmark",
    accountNumber,
    account_number: accountNumber,
    goal_ids: Array.isArray(row.goal_ids) ? row.goal_ids : [],
  };
}

export async function fetchWallets(): Promise<Wallet[]> {
  const { data, error } = await supabase
    .from("wallets")
    .select("*")
    .eq("is_archived", false)
    .order("created_at", { ascending: true });

  if (error) fail(error);
  return (data || []).map(mapWallet);
}

export async function fetchWalletById(id: string): Promise<Wallet | null> {
  const { data, error } = await supabase.from("wallets").select("*").eq("id", id).maybeSingle();
  if (error) fail(error);
  return data ? mapWallet(data) : null;
}

export async function createWallet(wallet: Omit<Wallet, "id">): Promise<Wallet> {
  const accNum = wallet.accountNumber || wallet.account_number || null;
  const { data, error } = await supabase
    .from("wallets")
    .insert({
      name: wallet.name,
      type: wallet.type,
      balance: wallet.balance,
      currency: wallet.currency || "IDR",
      icon: wallet.icon || "Landmark",
      account_number: accNum,
      goal_ids: wallet.goal_ids || [],
    })
    .select()
    .single();

  if (error) fail(error);
  return mapWallet(data);
}

export async function updateWallet(
  id: string,
  wallet: Partial<Pick<Wallet, "name" | "type" | "account_number" | "icon" | "goal_ids">> & {
    balance?: number;
    accountNumber?: string;
  }
): Promise<Wallet> {
  // Only real DB columns are sent (never the camelCase alias).
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (wallet.name !== undefined) payload.name = wallet.name;
  if (wallet.type !== undefined) payload.type = wallet.type;
  if (wallet.balance !== undefined) payload.balance = wallet.balance;
  if (wallet.icon !== undefined) payload.icon = wallet.icon;
  if (wallet.goal_ids !== undefined) payload.goal_ids = wallet.goal_ids;
  if (wallet.accountNumber !== undefined || wallet.account_number !== undefined) {
    payload.account_number = wallet.accountNumber || wallet.account_number || null;
  }

  const { data, error } = await supabase
    .from("wallets")
    .update(payload)
    .eq("id", id)
    .select()
    .maybeSingle();

  if (error) fail(error);
  if (!data) throw new Error("wallets.errors.notFound");
  return mapWallet(data);
}

export async function deleteWallet(id: string): Promise<void> {
  const { error } = await supabase.from("wallets").update({ is_archived: true }).eq("id", id);
  if (error) fail(error);
}

export async function updateWalletBalance(id: string, newBalance: number): Promise<void> {
  const { error } = await supabase
    .from("wallets")
    .update({ balance: newBalance, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(error);
}

export async function updateWalletGoals(walletId: string, goalIds: string[]): Promise<Wallet> {
  const cleanGoalIds = Array.from(
    new Set((goalIds || []).filter((id): id is string => typeof id === "string" && id.trim().length > 0))
  );

  const { data, error } = await supabase
    .from("wallets")
    .update({ goal_ids: cleanGoalIds, updated_at: new Date().toISOString() })
    .eq("id", walletId)
    .select()
    .maybeSingle();

  if (error) fail(error);
  if (!data) throw new Error("wallets.errors.notFound");

  // Two sources of truth: wallet.goal_ids and goal.wallet_id (legacy single link). A goal is
  // "connected" if either matches, so unlinking must also clear the legacy goal.wallet_id.
  const { data: legacy, error: legacyErr } = await supabase
    .from("goals")
    .select("id")
    .eq("wallet_id", walletId);
  if (legacyErr) fail(legacyErr);
  const toClear = (legacy || []).map((g: any) => g.id).filter((gid: string) => !cleanGoalIds.includes(gid));
  if (toClear.length > 0) {
    const { error: clearErr } = await supabase.from("goals").update({ wallet_id: null }).in("id", toClear);
    if (clearErr) fail(clearErr);
  }

  return mapWallet(data);
}

/**
 * Moves money between two wallets. `amount` and the fee leave the first wallet in its currency;
 * between wallets of different currencies `toAmount` is what arrives, in the second wallet's
 * currency (the database refuses such a transfer without it).
 */
export async function transferBetweenWallets(params: {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  toAmount?: number;
  adminFee?: number;
  note?: string;
}): Promise<void> {
  const fee = params.adminFee || 0;
  if (!(params.amount > 0)) throw new Error("wallets.errors.invalidAmount");
  if (params.toAmount !== undefined && !(params.toAmount > 0)) throw new Error("wallets.errors.invalidAmount");
  if (params.fromWalletId === params.toWalletId) throw new Error("wallets.errors.sameWallet");

  // The row first: if the database refuses it, no balance has moved.
  const { data: row, error } = await supabase
    .from("transactions")
    .insert({
      wallet_id: params.fromWalletId,
      to_wallet_id: params.toWalletId,
      type: "TRANSFER",
      amount: params.amount,
      ...(params.toAmount !== undefined ? { to_amount: params.toAmount } : {}),
      category: "Transfer Antar Dompet",
      description: params.note || "Transfer saldo",
      admin_fee: fee,
      date: new Date().toISOString().split("T")[0],
    })
    .select() // to_amount only exists once multi-currency.sql is applied
    .single();
  if (error) fail(error);
  // The database keeps to_amount only between currencies; otherwise the same amount arrives.
  const received = row.to_amount == null ? params.amount : Number(row.to_amount);

  try {
    await adjustNumeric("wallets", params.fromWalletId, "balance", -(params.amount + fee));
    try {
      await adjustNumeric("wallets", params.toWalletId, "balance", received);
    } catch (err) {
      // ponytail: best-effort rollback of the debit, not a DB transaction; use an RPC if strict atomicity is needed
      await adjustNumeric("wallets", params.fromWalletId, "balance", params.amount + fee).catch(() => {});
      throw err;
    }
  } catch (err) {
    await supabase.from("transactions").delete().eq("id", row.id);
    throw err;
  }
}
