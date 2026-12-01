// From the Meta app's values: checks them, finds the bot's number, makes up the verify token and
// asks Meta to deliver this account's messages here. When Meta refuses that last step, the
// address and verify token are reported back to be entered in the Meta dashboard.
import { graphUrl, randomHex, webhookBase } from "../_shared/bot/config.ts";
import type { Deps } from "../_shared/gate.ts";
import { call, field, saveAndRegister, type SetupResult } from "./save.ts";

/** Meta rejects a request whose proof was not made with the app's own secret. */
async function appSecretProof(appSecret: string, token: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function setUpWhatsapp(deps: Deps, values: any): Promise<SetupResult> {
  const token = field(values?.token, /^[A-Za-z0-9_-]{40,600}$/);
  if (!token) return { problem: "bad_token" };
  const appSecret = field(values?.app_secret, /^[a-f0-9]{32}$/i);
  if (!appSecret) return { problem: "bad_secret" };
  const phoneId = field(values?.phone_number_id, /^\d{5,25}$/);
  const wabaId = field(values?.waba_id, /^\d{5,25}$/);
  if (!phoneId || !wabaId) return { problem: "invalid_input" };

  const meta = (path: string, init: RequestInit = {}) =>
    call(deps, "whatsapp", `${graphUrl(deps)}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    });

  const proof = await appSecretProof(appSecret, token);
  const found = await meta(`/${phoneId}?fields=display_phone_number&appsecret_proof=${proof}`);
  if (!found.ok) {
    const message = String((await found.json().catch(() => null))?.error?.message ?? "");
    if (/appsecret_proof/i.test(message)) return { problem: "bad_secret" };
    return { problem: found.status === 401 ? "bad_token" : "platform_failed" };
  }
  const number = String((await found.json()).display_phone_number ?? "").replace(/\D/g, "");
  if (!number) return { problem: "platform_failed" };

  const bot = {
    token, app_secret: appSecret, phone_number_id: phoneId, waba_id: wabaId, number,
    verify_token: randomHex(),
  };
  const callback = `${webhookBase(deps)}/whatsapp`;
  let delivered = false;
  await saveAndRegister(deps, "whatsapp", bot, (c) => c.phone_number_id, async () => {
    // The app has to be subscribed to the account before its address can be replaced.
    const subscribed = await meta(`/${wabaId}/subscribed_apps`, { method: "POST" }).catch(() => null);
    const overridden = subscribed?.ok
      ? await meta(`/${wabaId}/subscribed_apps`, {
        method: "POST",
        body: JSON.stringify({ override_callback_uri: callback, verify_token: bot.verify_token }),
      }).catch(() => null)
      : null;
    delivered = !!overridden?.ok;
    // Kept either way: the dashboard can be pointed here by hand.
    return true;
  });
  return delivered
    ? {}
    : {
      manual: [
        { name: "callback_url", value: callback },
        { name: "verify_token", value: bot.verify_token },
      ],
    };
}
