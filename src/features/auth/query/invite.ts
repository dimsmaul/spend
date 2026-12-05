import { supabase } from "@/lib/supabase";

export const INVITE_MIN_PASSWORD = 8;

/**
 * Accepts an invitation with the code from the email (Supabase invite OTP), then sets the password.
 * A code works once: after a refused password, call again with `verified` so only the password is
 * retried. Returns which step failed, or null. Same flow as the mobile app's accept-invite screen.
 */
export async function acceptInvite(
  email: string,
  code: string,
  password: string,
  verified: boolean,
): Promise<"code" | "password" | null> {
  if (!verified) {
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "invite" }).catch(() => ({ error: true }));
    if (error) return "code";
  }
  const { error } = await supabase.auth.updateUser({ password }).catch(() => ({ error: true }));
  return error ? "password" : null;
}
