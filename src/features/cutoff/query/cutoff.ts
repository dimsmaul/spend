import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";
import type { CutoffConfig } from "../types";
import { DEFAULT_CUTOFF } from "./cutoff-math";

const KEY = "cutoff";

/** Stored setting, or plain calendar months when nothing is saved yet. */
export async function fetchCutoff(): Promise<CutoffConfig> {
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) fail(error);
  const v = data?.value as Partial<CutoffConfig> | undefined;
  if (!v) return DEFAULT_CUTOFF;
  return {
    mode: v.mode === "LAST_WORKDAY" ? "LAST_WORKDAY" : "FIXED_DAY",
    day: Number.isInteger(v.day) && v.day! >= 1 && v.day! <= 31 ? v.day! : 1,
    starts: v.starts && typeof v.starts === "object" ? v.starts : {},
  };
}

export async function saveCutoff(config: CutoffConfig): Promise<CutoffConfig> {
  const { data: existing, error: readErr } = await supabase.from("app_settings").select("key").eq("key", KEY).maybeSingle();
  if (readErr) fail(readErr);
  const row = { value: config, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("app_settings").update(row).eq("key", KEY)
    : await supabase.from("app_settings").insert({ key: KEY, ...row });
  if (error) fail(error);
  return config;
}
