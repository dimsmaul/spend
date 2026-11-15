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
