// Chat bots (Telegram, Discord, WhatsApp), reached through the `bot` Edge Function. Tokens are
// only ever sent to the server and never come back. Same calls as the mobile app.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type Platform = "telegram" | "discord" | "whatsapp";

export interface Bot {
  platform: Platform;
  /** The server has what it needs for this platform. */
  available: boolean;
  linked: boolean;
  /** Who is connected, as the platform names them. */
  label: string | null;
}

/** A value to paste into the platform's own dashboard, for what a server may not change. */
export interface ManualStep {
  name: "redirect_url" | "callback_url" | "verify_token";
  value: string;
}

/** Server error codes that have their own wording. */
const KNOWN = [
  "not_signed_in",
  "not_allowed",
  "not_configured",
  "not_found",
  "rate_limited",
  "photo_gone",
  "invalid_input",
  "bad_token",
  "bad_secret",
  "platform_failed",
];

/** A failure is thrown as a `bots.errors.<code>` translation key. */
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("bot", { body });
  if (error) {
    const response = (error as { context?: Response }).context;
    // A function that is not deployed yet answers 404.
    if (response?.status === 404) throw new Error("bots.errors.not_deployed");
    const answer = await response?.json?.().catch(() => null);
    throw new Error(`bots.errors.${KNOWN.includes(answer?.error) ? answer.error : "failed"}`);
  }
  return data;
}

export async function fetchBots(): Promise<Bot[]> {
  const data = await call({ action: "status" });
  if (!Array.isArray(data?.bots)) throw new Error("bots.errors.failed");
  return data.bots;
}

/** The address that opens the chat app with a one-time linking code (valid 10 minutes). */
export async function connectBot(platform: Platform): Promise<string> {
  const data = await call({ action: "connect", platform });
  if (typeof data?.url !== "string") throw new Error("bots.errors.failed");
  return data.url;
}

/** Saves the pasted values. Ends with either the address to open or steps left by hand. */
export async function setUpBot(
  platform: Platform,
  values: Record<string, string>,
): Promise<{ url?: string; manual?: ManualStep[] }> {
  const data = await call({ action: "setup", platform, values });
  if (Array.isArray(data?.manual)) return { manual: data.manual };
  if (typeof data?.url !== "string") throw new Error("bots.errors.failed");
  return { url: data.url };
}

export async function disconnectBot(platform: Platform): Promise<void> {
  await call({ action: "disconnect", platform });
}

/** A signed link (five minutes) to a receipt photo sent to a bot. */
export async function fetchReceiptPhoto(path: string): Promise<string> {
  const data = await call({ action: "photo", path });
  if (typeof data?.url !== "string") throw new Error("bots.errors.failed");
  return data.url;
}

export function useBots() {
  // A refusal (not allowed, not deployed) does not change by asking again. Linking finishes in the
  // chat app, so coming back to this tab reads the status again (react-query's refetch on focus).
  return useQuery({ queryKey: ["bots"], queryFn: fetchBots, retry: false, refetchOnWindowFocus: "always" });
}

export function useDisconnectBot() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: disconnectBot,
    onSettled: () => client.invalidateQueries({ queryKey: ["bots"] }),
  });
}

export function useReceiptPhoto(path: string | null) {
  return useQuery({
    queryKey: ["receipt-photo", path],
    queryFn: () => fetchReceiptPhoto(path!),
    enabled: !!path,
    // The signed link lasts five minutes.
    staleTime: 4 * 60_000,
    gcTime: 4 * 60_000,
    retry: false,
  });
}
