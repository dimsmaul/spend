import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";
import { isBackgroundSetting, type BackgroundSetting } from "./theme-presets";

const KEY = "background";
export const BACKGROUND_BUCKET = "backgrounds";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The saved background, or null when nothing is saved yet. */
export async function fetchBackground(): Promise<BackgroundSetting | null> {
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) fail(error);
  return isBackgroundSetting(data?.value) ? data.value : null;
}

export async function saveBackground(background: BackgroundSetting): Promise<BackgroundSetting> {
  const { data: existing, error: readErr } = await supabase.from("app_settings").select("key").eq("key", KEY).maybeSingle();
  if (readErr) fail(readErr);
  const row = { value: background, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("app_settings").update(row).eq("key", KEY)
    : await supabase.from("app_settings").insert({ key: KEY, ...row });
  if (error) fail(error);
  return background;
}

/** Uploads a picture to the public Supabase Storage bucket and returns where it lives. */
export async function uploadBackgroundImage(file: File): Promise<{ url: string; path: string }> {
  if (!file.type.startsWith("image/")) throw new Error("theme.errors.notImage");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("theme.errors.tooLarge");

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${crypto.randomUUID()}.${ext}`;
  const bucket = supabase.storage.from(BACKGROUND_BUCKET);
  const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
  if (error) fail(error);
  return { url: bucket.getPublicUrl(path).data.publicUrl, path };
}

/** Best effort: a leftover file is harmless, so a failed cleanup never blocks the user. */
export async function removeBackgroundImage(path: string): Promise<void> {
  await supabase.storage.from(BACKGROUND_BUCKET).remove([path]).catch(() => undefined);
}
