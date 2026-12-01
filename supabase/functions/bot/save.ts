// What the three setup flows share.
import { botConfig, writeConfig, type BotConfigs, type Platform } from "../_shared/bot/config.ts";
import { service } from "../_shared/bot/db.ts";
import type { Deps } from "../_shared/gate.ts";

export type Problem = "invalid_input" | "bad_token" | "bad_secret" | "platform_failed";

export interface SetupResult {
  problem?: Problem;
  /** Steps the platform does not let a server do: values to paste into its own dashboard. */
  manual?: { name: string; value: string }[];
}

/** A pasted value, trimmed, or "" when it does not look right. */
export const field = (value: unknown, pattern: RegExp) => {
  const text = typeof value === "string" ? value.trim() : "";
  return pattern.test(text) ? text : "";
};

/**
 * Credentials are part of some addresses, so a network error is replaced before it can be logged.
 */
export async function call(deps: Deps, label: string, url: string, init: RequestInit = {}) {
  try {
    return await deps.fetch(url, init);
  } catch {
    throw new Error(`${label} unreachable`);
  }
}

/**
 * Saves first, because the platform may call the webhook while it is being registered. When
 * `register` fails, what was there before is put back. `identity` says whether it is another bot:
 * then the old links are dropped.
 */
export async function saveAndRegister<P extends Platform>(
  deps: Deps,
  platform: P,
  next: BotConfigs[P],
  identity: (config: BotConfigs[P]) => string,
  register: (previous: BotConfigs[P] | null) => Promise<boolean>,
): Promise<boolean> {
  const previous = await botConfig(deps, platform);
  await writeConfig(deps, platform, next);
  const registered = await register(previous).catch(() => false);
  if (!registered) {
    if (previous) await writeConfig(deps, platform, previous);
    else await service(deps).must(`/rest/v1/bot_config?name=eq.${platform}`, "DELETE");
    return false;
  }
  if (previous && identity(previous) !== identity(next)) {
    await service(deps).must(`/rest/v1/bot_links?platform=eq.${platform}`, "DELETE");
  }
  return true;
}
