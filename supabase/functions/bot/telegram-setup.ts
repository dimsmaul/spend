// From the one token BotFather gives: checks it, finds the bot's name, makes up the webhook
// secret and tells Telegram where to deliver.
import { randomHex, webhookBase } from "../_shared/bot/config.ts";
import type { Deps } from "../_shared/gate.ts";
import { call, field, saveAndRegister, type SetupResult } from "./save.ts";

export async function setUpTelegram(deps: Deps, values: any): Promise<SetupResult> {
  const token = field(values?.token, /^\d{5,20}:[A-Za-z0-9_-]{30,100}$/);
  if (!token) return { problem: "bad_token" };

  const telegram = (botToken: string, method: string, body: unknown = {}) =>
    call(deps, `telegram ${method}`, `https://api.telegram.org/bot${botToken}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const me = await telegram(token, "getMe");
  if (me.status === 401 || me.status === 404) return { problem: "bad_token" };
  const username = me.ok ? (await me.json())?.result?.username : null;
  if (!username) return { problem: "platform_failed" };

  const bot = { token, username, webhook_secret: randomHex() };
  const saved = await saveAndRegister(deps, "telegram", bot, (c) => c.username, async (previous) => {
    const hook = await telegram(token, "setWebhook", {
      url: `${webhookBase(deps)}/telegram`,
      secret_token: bot.webhook_secret,
      allowed_updates: ["message"],
    });
    if (hook.ok && previous && previous.username !== username) {
      // The replaced bot stops delivering; failing to tell it does not matter.
      await telegram(previous.token, "deleteWebhook").catch(() => null);
    }
    return hook.ok;
  });
  return saved ? {} : { problem: "platform_failed" };
}
