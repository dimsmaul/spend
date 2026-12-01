// Which AI provider the project uses. The choice and the keys are entered from the app and kept in
// the closed bot_config table (row "ai"). Without that row, OpenRouter with the function secret is
// used, as before.
import { readConfig } from "./bot/config.ts";
import type { Deps } from "./gate.ts";

export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";
export const ANTHROPIC_MODEL = "claude-haiku-5-5";

export type Provider = "openrouter" | "anthropic";

export interface AiSettings {
  provider: Provider;
  openrouter_key?: string;
  anthropic_key?: string;
}

export interface Ai {
  provider: Provider;
  key: string;
  model: string;
}

export const modelOf = (deps: Deps, provider: Provider) =>
  provider === "anthropic" ? ANTHROPIC_MODEL : deps.env("OPENROUTER_MODEL") || DEFAULT_MODEL;

export const keyOf = (deps: Deps, settings: AiSettings | null, provider: Provider) =>
  provider === "anthropic"
    ? settings?.anthropic_key
    : settings?.openrouter_key || deps.env("OPENROUTER_API_KEY");

export const readAiSettings = (deps: Deps) => readConfig<AiSettings>(deps, "ai");

/** Null when the chosen provider has no key. Throws when the choice cannot be read. */
export async function resolveAi(deps: Deps): Promise<Ai | null> {
  const settings = await readAiSettings(deps);
  const provider = settings?.provider ?? "openrouter";
  const key = keyOf(deps, settings, provider);
  return key ? { provider, key, model: modelOf(deps, provider) } : null;
}
