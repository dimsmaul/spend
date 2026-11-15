import { supabase } from "@/lib/supabase";
import type { Goal } from "@/types";
import { adjustNumeric, fail } from "@/lib/api/atomic";

const GOAL_SELECT = "*, wallets!goals_wallet_id_fkey(name)";

/** Progress percentage clamped to 0-100; 0 when target is 0/invalid or amounts are not numbers. */
export function goalProgress(current: number, target: number): number {
  const c = Number(current);
  const t = Number(target);
  if (!Number.isFinite(c) || !Number.isFinite(t) || t <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((c / t) * 100)));
}

/** Amount still needed to reach the target; never negative. */
export function goalRemaining(current: number, target: number): number {
  const c = Number(current);
  const t = Number(target);
  if (!Number.isFinite(c) || !Number.isFinite(t)) return 0;
  return Math.max(0, t - c);
}

function mapGoal(g: any): Goal {
  return {
    id: g.id,
    name: g.name,
    target_amount: Number(g.target_amount),
    current_amount: Number(g.current_amount),
    deadline: g.deadline || null,
    is_emergency_fund: g.is_emergency_fund,
    wallet_id: g.wallet_id,
    wallet_name: g.wallets?.name || null,
    icon: g.icon || null,
    created_at: g.created_at,
  };
}

export async function fetchGoals(): Promise<Goal[]> {
  const { data, error } = await supabase
    .from("goals")
    .select(GOAL_SELECT)
    .order("created_at", { ascending: true });

  if (error) fail(error);
  return (data || []).map(mapGoal);
}

export async function createGoal(goal: {
  name: string;
  target_amount: number;
  current_amount?: number;
  deadline?: string;
  wallet_id?: string;
  icon?: string;
  is_emergency_fund?: boolean;
}): Promise<Goal> {
  const { data, error } = await supabase
    .from("goals")
    .insert({
      name: goal.name,
      target_amount: goal.target_amount,
      current_amount: goal.current_amount || 0,
      deadline: goal.deadline || null,
      wallet_id: goal.wallet_id || null,
      icon: goal.icon || null,
      is_emergency_fund: goal.is_emergency_fund || false,
    })
    .select(GOAL_SELECT)
    .single();

  if (error) fail(error);
  return mapGoal(data);
}

/** Edits the goal's own fields. The saved amount is not editable here: it only moves through deposits and transactions. */
export async function updateGoal(
  id: string,
  goal: { name: string; target_amount: number; deadline?: string | null; icon?: string | null; wallet_id?: string | null }
): Promise<Goal> {
  const { data, error } = await supabase
    .from("goals")
    .update({
      name: goal.name,
      target_amount: goal.target_amount,
      deadline: goal.deadline || null,
      icon: goal.icon || null,
      wallet_id: goal.wallet_id || null,
    })
    .eq("id", id)
    .select(GOAL_SELECT)
    .maybeSingle();

  if (error) fail(error);
  if (!data) throw new Error("goals.errors.notFound");
  return mapGoal(data);
}

/**
 * Earmark more of the money you already have for a goal. A goal is a PART of a wallet, not money
 * moved out of it, so this only raises the goal's current_amount and never touches a wallet balance.
 */
export async function depositToGoal(params: { goalId: string; amount: number }): Promise<void> {
  if (!(params.amount > 0)) throw new Error("goals.errors.invalidAmount");

  await adjustNumeric("goals", params.goalId, "current_amount", params.amount);

  const { error } = await supabase.from("goal_transactions").insert({
    goal_id: params.goalId,
    amount: params.amount,
    direction: "DEPOSIT",
  });
  if (error) fail(error);
}

export async function deleteGoal(id: string): Promise<void> {
  const { error } = await supabase.from("goals").delete().eq("id", id);
  if (error) fail(error);

  // Drop the dangling id from any wallet's goal_ids (no FK on that array column).
  const { data: wallets, error: wErr } = await supabase
    .from("wallets")
    .select("id, goal_ids")
    .contains("goal_ids", [id]);
  if (wErr) fail(wErr);
  for (const w of wallets || []) {
    const { error: uErr } = await supabase
      .from("wallets")
      .update({ goal_ids: (w.goal_ids || []).filter((gid: string) => gid !== id) })
      .eq("id", w.id);
    if (uErr) fail(uErr);
  }
}
