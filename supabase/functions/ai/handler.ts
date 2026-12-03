// The app's AI settings: which provider is used, and its key. Any member may change them.
// Keys are checked with the provider, saved in the closed bot_config table and never sent back.
// Kept free of Deno APIs so it can be tested anywhere.
import {
  ANTHROPIC_MODEL, keyOf, modelOf, readAiSettings, type AiSettings, type Provider,
} from "../_shared/ai.ts";
import { writeConfig } from "../_shared/bot/config.ts";
import { fail, preflight, reply, signedInUser, type Deps } from "../_shared/gate.ts";
import { isMember } from "../_shared/member.ts";

const PROVIDERS: Provider[] = ["openrouter", "anthropic"];
const KEY = /^[A-Za-z0-9_-]{20,300}$/;

/** Asks the provider something free that only a working key can answer. */
async function checkKey(deps: Deps, provider: Provider, key: string): Promise<"bad_key" | "platform_failed" | null> {
  try {
    if (provider === "anthropic") {
      if (!deps.anthropic) return "platform_failed";
      // Also proves that this key may use the model.
      await deps.anthropic(key).models.retrieve(ANTHROPIC_MODEL);
      return null;
    }
    const response = await deps.fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (response.ok) return null;
    return response.status === 401 || response.status === 403 ? "bad_key" : "platform_failed";
  } catch (error) {
    const status = (error as { status?: number }).status;
    return status === 401 || status === 403 ? "bad_key" : "platform_failed";
  }
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();
    if (request.method !== "POST") return fail(405, "method_not_allowed");
    const user = await signedInUser(request, deps);
    if (!user) return fail(401, "not_signed_in");
    if (!(await isMember(deps, user))) return fail(403, "not_allowed");
    const input: any = await request.json().catch(() => null);

    try {
      const settings = await readAiSettings(deps);

      if (input?.action === "status") {
        return reply(200, {
          provider: settings?.provider ?? "openrouter",
          providers: PROVIDERS.map((id) => ({
            id,
            model: modelOf(deps, id),
            hasKey: !!keyOf(deps, settings, id),
          })),
        });
      }

      const provider = input?.provider as Provider;
      if (input?.action !== "save" || !PROVIDERS.includes(provider)) return fail(400, "invalid_input");

      const next: AiSettings = { ...settings, provider };
      const pasted = typeof input.key === "string" ? input.key.trim() : "";
      if (pasted) {
        if (!KEY.test(pasted)) return fail(400, "bad_key");
        const problem = await checkKey(deps, provider, pasted);
        if (problem) return fail(400, problem);
        next[provider === "anthropic" ? "anthropic_key" : "openrouter_key"] = pasted;
      } else if (!keyOf(deps, settings, provider)) {
        return fail(400, "no_key");
      }
      await writeConfig(deps, "ai", next);
      return reply(200, { ok: true });
    } catch (error) {
      console.error(error instanceof Error ? error.name : "error");
      return fail(500, "failed");
    }
  };
}
