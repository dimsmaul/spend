import { supabase } from "@/lib/supabase";
import type { Budget } from "../types";
import { fail } from "@/lib/api/atomic";
import { checkCategoryName, deleteCategory, fetchCategories, isLockedCategory } from "@/features/categories/query/categories";
import { fetchCutoff } from "@/features/cutoff/query/cutoff";
import { DEFAULT_CUTOFF, periodOf, todayLocal } from "@/features/cutoff/query/cutoff-math";

function mapBudget(b: any, categoryIds: string[] = [], spent?: number): Budget {
  return {
    id: b.id,
    category: b.category,
    target_amount: Number(b.target_amount),
    spent_amount: spent ?? Number(b.spent_amount),
    period: b.period,
    color: b.color,
    category_ids: categoryIds,
  };
}

/** budget id -> covered category ids. Read-only, so a missing link table just means "no categories yet". */
async function fetchLinks(budgetIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (budgetIds.length === 0) return map;
  const { data, error } = await supabase.from("budget_categories").select("budget_id, category_id").in("budget_id", budgetIds);
  if (error) return map;
  for (const l of data || []) map.set(l.budget_id, [...(map.get(l.budget_id) || []), l.category_id]);
  return map;
}

async function setLinks(budgetId: string, categoryIds: string[]): Promise<void> {
  const { error: delErr } = await supabase.from("budget_categories").delete().eq("budget_id", budgetId);
  if (delErr) fail(delErr);
  if (categoryIds.length === 0) return;
  const { error } = await supabase
    .from("budget_categories")
    .insert(categoryIds.map((category_id) => ({ budget_id: budgetId, category_id })));
  if (error) fail(error);
}

/**
 * What each budget has really spent, calculated from the transactions on every read: the EXPENSE
 * transactions of the budget's period (cut-off aware) whose category is one of the budget's categories,
 * in the base currency.
 * Reading it live means imports, edits, category changes and cut-off changes can never leave it stale.
 */
async function computeSpent(budgets: Array<{ id: string; period: string }>): Promise<Map<string, number>> {
  const spent = new Map<string, number>(budgets.map((b) => [b.id, 0]));
  if (budgets.length === 0) return spent;

  const links = await fetchLinks(budgets.map((b) => b.id));
  const categoryIds = [...new Set([...links.values()].flat())];
  if (categoryIds.length === 0) return spent;

  const { data: cats, error: cErr } = await supabase.from("categories").select("id, name").in("id", categoryIds);
  if (cErr) fail(cErr);
  const nameById = new Map((cats || []).map((c: any) => [c.id, c.name as string]));
  const names = [...new Set(nameById.values())];
  if (names.length === 0) return spent;

  const { data: txs, error: tErr } = await supabase
    .from("transactions")
    // "*": base_amount only exists once multi-currency.sql is applied; without it, amount is used
    .select("*")
    .eq("type", "EXPENSE")
    .in("category", names);
  if (tErr) fail(tErr);
  const cutoff = await fetchCutoff().catch(() => DEFAULT_CUTOFF);
  const withPeriod = (txs || []).map((t: any) => ({ ...t, period: periodOf(String(t.date), cutoff) }));

  for (const b of budgets) {
    const covered = new Set((links.get(b.id) ?? []).map((id) => nameById.get(id)));
    spent.set(
      b.id,
      withPeriod
        .filter((t) => t.period === b.period && covered.has(t.category))
        .reduce((sum, t) => sum + Number(t.base_amount ?? t.amount), 0)
    );
  }
  return spent;
}

/** Keeps the stored spent_amount column in step (it is a cache for other readers, not what the app displays). */
export async function recomputeSpent(budgetId: string): Promise<void> {
  const { data: budget, error: bErr } = await supabase.from("budgets").select("id, period").eq("id", budgetId).maybeSingle();
  if (bErr) fail(bErr);
  if (!budget) return;
  const spent = (await computeSpent([budget])).get(budgetId) ?? 0;
  const { error } = await supabase
    .from("budgets")
    .update({ spent_amount: spent, updated_at: new Date().toISOString() })
    .eq("id", budgetId);
  if (error) fail(error);
}

/** Deletes a category. Budgets that covered it lose it (cascade) and are recalculated. */
export async function deleteCategoryAndRecalc(categoryId: string): Promise<void> {
  // The fallback category stays, whichever screen asks (settings card or budget picker).
  const { data: row, error: rErr } = await supabase.from("categories").select("name").eq("id", categoryId).maybeSingle();
  if (rErr) fail(rErr);
  if (row && isLockedCategory(row.name)) throw new Error("categories.errors.locked");
  const { data: links, error: lErr } = await supabase.from("budget_categories").select("budget_id").eq("category_id", categoryId);
  if (lErr) fail(lErr);
  const { error: unlinkErr } = await supabase.from("budget_categories").delete().eq("category_id", categoryId);
  if (unlinkErr) fail(unlinkErr);
  await deleteCategory(categoryId);
  for (const l of links || []) await recomputeSpent(l.budget_id);
}

/** Records store the category by name, so a rename rewrites them too. */
const NAMED_BY_TEXT = ["transactions", "recurring_rules", "transaction_inbox"];

/**
 * Renames a category and every record that uses it, then recalculates the budgets covering it.
 * The category row goes last: after a failure it still has the old name, so trying again picks up
 * the records that were not rewritten yet. Same order as the mobile app.
 */
export async function renameCategoryAndRecalc(categoryId: string, name: string): Promise<void> {
  const all = await fetchCategories();
  const current = all.find((c) => c.id === categoryId);
  if (!current) throw new Error("categories.errors.notFound");
  if (isLockedCategory(current.name)) throw new Error("categories.errors.locked");
  const next = checkCategoryName(name, all, categoryId);
  if (next === current.name) return;
  for (const table of NAMED_BY_TEXT) {
    const { error } = await supabase.from(table).update({ category: next }).eq("category", current.name);
    if (error) fail(error);
  }
  const { error } = await supabase.from("categories").update({ name: next }).eq("id", categoryId);
  if (error) fail(error);
  const { data: links, error: lErr } = await supabase.from("budget_categories").select("budget_id").eq("category_id", categoryId);
  if (lErr) fail(lErr);
  for (const l of links || []) await recomputeSpent(l.budget_id);
}

export async function fetchBudgets(period?: string): Promise<Budget[]> {
  const currentPeriod =
    period || periodOf(todayLocal(), await fetchCutoff().catch(() => DEFAULT_CUTOFF));
  const { data, error } = await supabase.from("budgets").select("*").eq("period", currentPeriod);
  if (error) fail(error);
  const links = await fetchLinks((data || []).map((b: any) => b.id));
  const spent = await computeSpent(data || []);
  return (data || []).map((b: any) => mapBudget(b, links.get(b.id), spent.get(b.id)));
}

export async function fetchBudgetById(id: string): Promise<Budget | null> {
  const { data, error } = await supabase.from("budgets").select("*").eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  const links = await fetchLinks([id]);
  const spent = await computeSpent([data]);
  return mapBudget(data, links.get(id), spent.get(id));
}

export async function updateBudgetTarget(id: string, newTarget: number): Promise<void> {
  const { data, error } = await supabase
    .from("budgets")
    .update({ target_amount: newTarget, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) fail(error);
  if (!data || data.length === 0) throw new Error("budget.errors.notFound");
}

export async function updateBudget(
  id: string,
  budget: Partial<Pick<Budget, "category" | "target_amount" | "period" | "color" | "category_ids">>
): Promise<Budget> {
  const { category_ids, ...columns } = budget;
  const { data, error } = await supabase
    .from("budgets")
    .update({ ...columns, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("budget.errors.notFound");
  if (category_ids) {
    await setLinks(id, category_ids);
    await recomputeSpent(id);
    const { data: fresh } = await supabase.from("budgets").select("*").eq("id", id).maybeSingle();
    return mapBudget(fresh ?? data, category_ids);
  }
  return mapBudget(data, category_ids ?? (await fetchLinks([id])).get(id));
}

export async function deleteBudget(id: string): Promise<void> {
  const { error } = await supabase.from("budgets").delete().eq("id", id);
  if (error) fail(error);
}

export async function createBudget(budget: Omit<Budget, "id">): Promise<Budget> {
  const { data, error } = await supabase
    .from("budgets")
    .insert({
      category: budget.category,
      target_amount: budget.target_amount,
      spent_amount: budget.spent_amount || 0,
      period: budget.period,
      color: budget.color,
    })
    .select()
    .single();
  if (error) fail(error);
  const categoryIds = budget.category_ids ?? [];
  try {
    await setLinks(data.id, categoryIds);
    await recomputeSpent(data.id);
  } catch (err) {
    await supabase.from("budgets").delete().eq("id", data.id);
    throw err;
  }
  const { data: fresh } = await supabase.from("budgets").select("*").eq("id", data.id).maybeSingle();
  return mapBudget(fresh ?? data, categoryIds);
}
