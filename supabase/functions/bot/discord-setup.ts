// From the bot token and client secret: reads the application's id and public key, then sets the
// interactions address, turns on user install and registers /struk. Discord has no API for the
// OAuth redirect address, so that one is reported back when it is missing.
import { discordRedirect, webhookBase } from "../_shared/bot/config.ts";
import type { Deps } from "../_shared/gate.ts";
import { call, field, saveAndRegister, type SetupResult } from "./save.ts";

const API = "https://discord.com/api/v10";

const COMMANDS = [
  {
    name: "struk",
    description: "Kirim foto struk ke Inbox",
    type: 1,
    // Installable by a server or by a user, and usable in both kinds of chat.
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [{ type: 11, name: "foto", description: "Foto struk", required: true }],
  },
];

export async function setUpDiscord(deps: Deps, values: any): Promise<SetupResult> {
  const botToken = field(values?.bot_token, /^[A-Za-z0-9._-]{50,120}$/);
  if (!botToken) return { problem: "bad_token" };
  const clientSecret = field(values?.client_secret, /^[A-Za-z0-9_-]{20,80}$/);
  if (!clientSecret) return { problem: "bad_secret" };

  const asBot = (path: string, method = "GET", body?: unknown) =>
    call(deps, `discord ${method} ${path}`, `${API}${path}`, {
      method,
      headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });

  const found = await asBot("/applications/@me");
  if (found.status === 401) return { problem: "bad_token" };
  if (!found.ok) return { problem: "platform_failed" };
  const application = await found.json();
  const appId = String(application.id);

  // A token request for the app itself only succeeds with the right secret.
  const secretCheck = await call(deps, "discord token", `${API}/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${appId}:${clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "identify" }),
  });
  if (secretCheck.status === 401 || secretCheck.status === 400) return { problem: "bad_secret" };
  if (!secretCheck.ok) return { problem: "platform_failed" };

  const bot = {
    bot_token: botToken,
    client_secret: clientSecret,
    app_id: appId,
    public_key: String(application.verify_key),
  };
  const saved = await saveAndRegister(deps, "discord", bot, (c) => c.app_id, async () => {
    // Discord tests the address at once, with the public key saved above.
    const edited = await asBot("/applications/@me", "PATCH", {
      interactions_endpoint_url: `${webhookBase(deps)}/discord`,
      integration_types_config: {
        ...application.integration_types_config,
        "1": { oauth2_install_params: { scopes: ["applications.commands"], permissions: "0" } },
      },
    });
    if (!edited.ok) return false;
    return (await asBot(`/applications/${appId}/commands`, "PUT", COMMANDS)).ok;
  });
  if (!saved) return { problem: "platform_failed" };

  const redirect = discordRedirect(deps);
  return application.redirect_uris?.includes(redirect)
    ? {}
    : { manual: [{ name: "redirect_url", value: redirect }] };
}
