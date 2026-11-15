import { supabase } from "@/lib/supabase";
import type { UserProfile } from "@/types";
import { fail } from "@/lib/api/atomic";

const PROFILE_COLUMNS = "id, name, email, currency, use_decimals, pin_enabled";

function mapProfile(data: any): UserProfile {
  return {
    id: data.id,
    name: data.name,
    email: data.email,
    currency: data.currency || "IDR",
    use_decimals: data.use_decimals || false,
    pin_enabled: data.pin_enabled || false,
  };
}

/** Id of the signed-in Supabase user, or null when there is no Supabase session. */
async function sessionUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.id ?? null;
}

export async function fetchProfile(): Promise<UserProfile> {
  const userId = await sessionUserId();
  // ponytail: without a Supabase session we take the first profile row (single-user setup)
  let query = supabase.from("profiles").select(PROFILE_COLUMNS);
  query = userId ? query.eq("id", userId) : query.limit(1);
  const { data, error } = await query.maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("profile.errors.notFound");
  return mapProfile(data);
}

export async function updateProfile(params: Partial<UserProfile>): Promise<void> {
  const id = params.id || (await fetchProfile()).id;
  const { data, error } = await supabase
    .from("profiles")
    .update({
      ...(params.name !== undefined && { name: params.name }),
      ...(params.currency !== undefined && { currency: params.currency }),
      ...(params.use_decimals !== undefined && { use_decimals: params.use_decimals }),
      ...(params.pin_enabled !== undefined && { pin_enabled: params.pin_enabled }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id");

  if (error) fail(error);
  if (!data || data.length === 0) throw new Error("profile.errors.notFound");
}
