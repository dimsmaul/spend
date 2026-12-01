// How each chat platform is set up. Everything is entered from the app and kept in the closed
// bot_config table, which only the server can read.
import type { Deps } from "../gate.ts";
import { eq, service } from "./db.ts";

export const PLATFORMS = ["telegram", "discord", "whatsapp"] as const;
export type Platform = (typeof PLATFORMS)[number];

// Tokens and secrets are never sent to the app and never logged.
export interface BotConfigs {
  telegram: {
    token: string;
    username: string;
    /** Telegram sends it back on every delivery, which proves the sender. */
    webhook_secret: string;
  };
  discord: { bot_token: string; client_secret: string; app_id: string; public_key: string };
  whatsapp: {
    token: string;
    phone_number_id: string;
    waba_id: string;
    app_secret: string;
    /** Digits of the bot's own number. */
    number: string;
    verify_token: string;
  };
}

export async function readConfig<T>(deps: Deps, name: string): Promise<T | null> {
  const response = await service(deps).must(
    `/rest/v1/bot_config?select=value&name=${eq(name)}`,
    "GET",
  );
  const [row] = await response.json();
  return row?.value ?? null;
}

export async function writeConfig(deps: Deps, name: string, value: unknown): Promise<void> {
  await service(deps).must(
    "/rest/v1/bot_config",
    "POST",
    { name, value, updated_at: new Date().toISOString() },
    { Prefer: "resolution=merge-duplicates" },
  );
}

export const botConfig = <P extends Platform>(deps: Deps, platform: P) =>
  readConfig<BotConfigs[P]>(deps, platform);

export const randomHex = () =>
  [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

export const graphUrl = (deps: Deps) =>
  `https://graph.facebook.com/${deps.env("WHATSAPP_GRAPH_VERSION") || "v26.0"}`;

export const webhookBase = (deps: Deps) => `${deps.env("SUPABASE_URL")}/functions/v1/bot-webhook`;
export const discordRedirect = (deps: Deps) => `${webhookBase(deps)}/discord/callback`;

/**
 * The address that opens the chat app with the linking code already filled in, or null when the
 * platform is not set up.
 */
export async function connectUrl(deps: Deps, platform: Platform, code: string): Promise<string | null> {
  if (platform === "telegram") {
    const bot = await botConfig(deps, "telegram");
    return bot && `https://t.me/${bot.username}?start=${code}`;
  }
  if (platform === "whatsapp") {
    const bot = await botConfig(deps, "whatsapp");
    return bot && `https://wa.me/${bot.number}?text=${encodeURIComponent(`link ${code}`)}`;
  }
  const bot = await botConfig(deps, "discord");
  if (!bot) return null;
  const query = new URLSearchParams({
    client_id: bot.app_id,
    response_type: "code",
    redirect_uri: discordRedirect(deps),
    // Installs the command for the user (1), and tells us who they are.
    integration_type: "1",
    scope: "identify applications.commands",
    state: code,
  });
  return `https://discord.com/oauth2/authorize?${query}`;
}
