import { botConfig, discordRedirect } from "../_shared/bot/config.ts";
import { addReceipt, findLink, linkChat, MAX_BYTES, TEXT } from "../_shared/bot/intake.ts";
import { fail, reply } from "../_shared/gate.ts";
import type { BotDeps } from "./handler.ts";
import { discordSigned } from "./verify.ts";

const API = "https://discord.com/api/v10";
const PING = 1;
const COMMAND = 2;
/** "Only you can see this". */
const PRIVATE = 64;
const FILE_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];

export async function discord(request: Request, deps: BotDeps): Promise<Response> {
  const body = await request.text();
  const signature = request.headers.get("x-signature-ed25519");
  // Without a signature there is nothing to check, so the database is not even read.
  const bot = signature ? await botConfig(deps, "discord") : null;
  const genuine = !!bot && await discordSigned(
    bot.public_key,
    signature,
    request.headers.get("x-signature-timestamp"),
    body,
  );
  if (!genuine) return fail(401, "bad_signature");

  const interaction = JSON.parse(body);
  if (interaction.type === PING) return reply(200, { type: 1 });
  if (interaction.type !== COMMAND || interaction.data?.name !== "struk") {
    return fail(400, "invalid_input");
  }
  deps.background(handleCommand(deps, bot.app_id, interaction));
  // Discord allows three seconds, so the answer is announced now and sent later.
  return reply(200, { type: 5, data: { flags: PRIVATE } });
}

async function handleCommand(deps: BotDeps, appId: string, interaction: any) {
  const answer = (content: string) =>
    deps.fetch(`${API}/webhooks/${appId}/${interaction.token}/messages/@original`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });

  try {
    const userId = String(interaction.member?.user?.id ?? interaction.user?.id ?? "");
    const link = userId ? await findLink(deps, "discord", userId) : null;
    if (!link) return void (await answer(TEXT.notLinked));

    const file = interaction.data.resolved?.attachments?.[interaction.data.options?.[0]?.value];
    const address = file?.url ? new URL(file.url) : null;
    if (!address || address.protocol !== "https:" || !FILE_HOSTS.includes(address.hostname)) {
      return void (await answer(TEXT.sendPhoto));
    }
    if (file.size > MAX_BYTES) return void (await answer(TEXT.tooBig));

    const text = await addReceipt(deps, "discord", link, String(interaction.id), async () => {
      const download = await deps.fetch(address.href);
      if (!download.ok) throw new Error(`discord download -> ${download.status}`);
      return new Uint8Array(await download.arrayBuffer());
    });
    if (text) await answer(text);
  } catch (error) {
    console.error(String(error));
    await answer(TEXT.failed).catch(() => {});
  }
}

/** Where Discord sends the browser after "Authorize": links the account that authorised. */
export async function discordCallback(url: URL, deps: BotDeps): Promise<Response> {
  // Edge Functions serve HTML as plain text, so the page is plain text to begin with.
  const page = (status: number, text: string) =>
    new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return page(400, "Dibatalkan. Kembali ke app dan coba lagi.");

  try {
    const bot = await botConfig(deps, "discord");
    if (!bot) return page(400, "Bot Discord belum disetel. Kembali ke app.");
    const exchange = await deps.fetch(`${API}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: bot.app_id,
        client_secret: bot.client_secret,
        grant_type: "authorization_code",
        code,
        redirect_uri: discordRedirect(deps),
      }),
    });
    if (!exchange.ok) return page(400, "Discord menolak. Kembali ke app dan coba lagi.");
    const { access_token } = await exchange.json();
    const me = await deps.fetch(`${API}/users/@me`, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!me.ok) return page(400, "Discord menolak. Kembali ke app dan coba lagi.");
    const account = await me.json();
    const linked = await linkChat(deps, "discord", state, String(account.id), account.username ?? "");
    return linked
      ? page(200, "Discord terhubung. Kembali ke app. Kirim struk dengan perintah /struk.")
      : page(400, TEXT.badCode);
  } catch (error) {
    console.error(String(error));
    return page(500, "Gagal menghubungkan. Coba lagi dari app.");
  }
}
