import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";
import { compilePattern, type CategoryRule } from "../rules";

const COLUMNS = "id, category_id, pattern, position";

/** Every rule in priority order, with its category's name. Rules of a category that is gone are left out. */
export async function fetchCategoryRules(): Promise<CategoryRule[]> {
  const [rules, categories] = await Promise.all([
    supabase.from("category_rules").select(COLUMNS).order("position", { ascending: true }),
    supabase.from("categories").select("id, name"),
  ]);
  if (rules.error) fail(rules.error);
  if (categories.error) fail(categories.error);
  const names = new Map((categories.data || []).map((c: any) => [c.id, c.name as string]));
  return (rules.data || []).flatMap((row: any) =>
    names.has(row.category_id)
      ? [{ id: row.id, categoryId: row.category_id, category: names.get(row.category_id)!, pattern: row.pattern, position: row.position }]
      : [],
  );
}

/** The rules for the import / form, or none when they cannot be read: a rule must never block an import. */
export const fetchCategoryRulesOrEmpty = () => fetchCategoryRules().catch(() => [] as CategoryRule[]);

/** A pattern that does not compile is refused here too, not only in the form. */
function assertPattern(pattern: string) {
  const result = compilePattern(pattern);
  if (!result.ok) throw new Error(`categoryRules.errors.${result.error}`);
}

export async function createCategoryRule(input: { categoryId: string; pattern: string }): Promise<void> {
  assertPattern(input.pattern);
  const { data, error: readError } = await supabase
    .from("category_rules")
    .select("position")
    .order("position", { ascending: false })
    .limit(1);
  if (readError) fail(readError);
  const position = (data?.[0]?.position ?? 0) + 1;
  const { error } = await supabase
    .from("category_rules")
    .insert({ category_id: input.categoryId, pattern: input.pattern.trim(), position });
  if (error) fail(error);
}

export async function updateCategoryRule(id: string, input: { categoryId: string; pattern: string }): Promise<void> {
  assertPattern(input.pattern);
  const { error } = await supabase
    .from("category_rules")
    .update({ category_id: input.categoryId, pattern: input.pattern.trim() })
    .eq("id", id);
  if (error) fail(error);
}

export async function deleteCategoryRule(id: string): Promise<void> {
  const { error } = await supabase.from("category_rules").delete().eq("id", id);
  if (error) fail(error);
}

/**
 * Moves a rule one place up or down, then renumbers the list 1..n (only rows whose number changed
 * are written), so equal or gappy positions heal themselves.
 * ponytail: several writes, not atomic; a failure part way leaves some old numbers, and the list
 * is renumbered by the next move. Use an RPC if that ever matters.
 */
export async function moveCategoryRule(rules: CategoryRule[], id: string, direction: -1 | 1): Promise<void> {
  const index = rules.findIndex((r) => r.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= rules.length) return;
  const order = [...rules];
  [order[index], order[target]] = [order[target], order[index]];
  for (const [i, rule] of order.entries()) {
    if (rule.position === i + 1) continue;
    const { error } = await supabase.from("category_rules").update({ position: i + 1 }).eq("id", rule.id);
    if (error) fail(error);
  }
}
