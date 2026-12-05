import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";
import type { Category } from "../types";

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from("categories").select("id, name").order("name", { ascending: true });
  if (error) fail(error);
  return (data || []).map((c: any) => ({ id: c.id, name: c.name }));
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) fail(error);
}

export async function createCategory(name: string): Promise<Category> {
  const { data, error } = await supabase.from("categories").insert({ name: name.trim() }).select("id, name").single();
  if (error) fail(error);
  return { id: data.id, name: data.name };
}

/** Used whenever nothing else fits, so it can be neither renamed nor deleted. */
export const FALLBACK_CATEGORY = "Lainnya";

export const isLockedCategory = (name: string) => name === FALLBACK_CATEGORY;

/** A usable category name, or a `categories.errors.*` key thrown. `ownId` is the one being renamed. */
export function checkCategoryName(name: string, existing: Category[], ownId?: string): string {
  const next = name.trim();
  if (!next) throw new Error("categories.errors.required");
  if (next.length > 50) throw new Error("categories.errors.tooLong");
  if (existing.some((c) => c.id !== ownId && c.name.toLowerCase() === next.toLowerCase())) {
    throw new Error("categories.errors.exists");
  }
  return next;
}
