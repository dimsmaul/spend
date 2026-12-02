// The AI provider settings, read and saved through the `ai` Edge Function. Keys are only ever sent
// to the server and never come back: the app learns whether one is saved, not what it is.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type Provider = "openrouter" | "anthropic";

export interface AiStatus {
  provider: Provider;
  providers: { id: Provider; model: string; hasKey: boolean }[];
}

/** Server error codes that have their own wording. */
const KNOWN = [
  "no_key",
  "bad_key",
  "platform_failed",
  "invalid_input",
  "not_signed_in",
  "not_allowed",
  "not_configured",
  "rate_limited",
];

/** A failure is thrown as an `aiSettings.errors.<code>` translation key. */
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("ai", { body });
  if (error) {
    const response = (error as { context?: Response }).context;
    // A function that is not deployed yet answers 404.
    if (response?.status === 404) throw new Error("aiSettings.errors.not_deployed");
    const answer = await response?.json?.().catch(() => null);
    throw new Error(`aiSettings.errors.${KNOWN.includes(answer?.error) ? answer.error : "failed"}`);
  }
  return data;
}

export async function fetchAiStatus(): Promise<AiStatus> {
  const data = await call({ action: "status" });
  if (!Array.isArray(data?.providers)) throw new Error("aiSettings.errors.failed");
  return data;
}

export function useAiStatus() {
  // A refusal (not allowed, not deployed) does not change by asking again.
  return useQuery({ queryKey: ["aiSettings"], queryFn: fetchAiStatus, retry: false });
}

export function useSaveAi() {
  const client = useQueryClient();
  return useMutation({
    /** An empty key keeps the one already saved for that provider. */
    mutationFn: async (input: { provider: Provider; key: string }) => {
      await call({ action: "save", ...input });
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["aiSettings"] }),
  });
}
