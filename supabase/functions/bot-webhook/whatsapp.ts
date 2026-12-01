import { botConfig, graphUrl, type BotConfigs } from "../_shared/bot/config.ts";
import { addReceipt, findLink, linkChat, MAX_BYTES, TEXT } from "../_shared/bot/intake.ts";
import { fail, reply } from "../_shared/gate.ts";
import type { BotDeps } from "./handler.ts";
import { same, whatsappSigned } from "./verify.ts";

/** Meta checks the webhook address once with this request. */
export async function whatsappVerify(url: URL, deps: BotDeps): Promise<Response> {
  const given = url.searchParams.get("hub.verify_token");
  const bot = url.searchParams.get("hub.mode") === "subscribe" && given
    ? await botConfig(deps, "whatsapp")
    : null;
  return bot && same(given, bot.verify_token)
    ? new Response(url.searchParams.get("hub.challenge") ?? "", {
      headers: { "Content-Type": "text/plain" },
    })
    : fail(403, "bad_signature");
}

export async function whatsapp(request: Request, deps: BotDeps): Promise<Response> {
  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  const bot = signature ? await botConfig(deps, "whatsapp") : null;
  if (!bot || !(await whatsappSigned(bot.app_secret, signature, body))) {
    return fail(401, "bad_signature");
  }
  const payload = JSON.parse(body);
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      // The same Meta app can serve several numbers; only ours counts.
      if (change.value?.metadata?.phone_number_id !== bot.phone_number_id) continue;
      for (const message of change.value.messages ?? []) {
        deps.background(handleMessage(deps, bot, message));
      }
    }
  }
  return reply(200, { ok: true });
}

async function handleMessage(deps: BotDeps, bot: BotConfigs["whatsapp"], message: any) {
  const from = String(message.from);
  const authorization = { Authorization: `Bearer ${bot.token}` };
  const say = (text: string) =>
    deps.fetch(`${graphUrl(deps)}/${bot.phone_number_id}/messages`, {
      method: "POST",
      headers: { ...authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: from, type: "text", text: { body: text } }),
    });

  try {
    const code = /^\s*link\s+([A-Za-z0-9_-]{20,64})\s*$/i.exec(message.text?.body ?? "")?.[1];
    if (code) {
      const linked = await linkChat(deps, "whatsapp", code, from, `+${from}`);
      await say(linked ? TEXT.linked : TEXT.badCode);
      return;
    }

    const link = await findLink(deps, "whatsapp", from);
    // Unknown numbers get no answer at all.
    if (!link) return;

    const media = message.image ??
      (message.document?.mime_type?.startsWith("image/") ? message.document : null);
    if (!media) return void (await say(TEXT.sendPhoto));

    const answer = await addReceipt(deps, "whatsapp", link, String(message.id), async () => {
      await say(TEXT.received);
      const info = await deps.fetch(`${graphUrl(deps)}/${encodeURIComponent(media.id)}`, {
        headers: authorization,
      });
      if (!info.ok) throw new Error(`whatsapp media -> ${info.status}`);
      const { url, file_size } = await info.json();
      // Too large: stop before downloading. One byte over the limit gives the right reply.
      if (file_size > MAX_BYTES) return new Uint8Array(MAX_BYTES + 1);
      const download = await deps.fetch(url, { headers: authorization });
      if (!download.ok) throw new Error(`whatsapp download -> ${download.status}`);
      return new Uint8Array(await download.arrayBuffer());
    });
    if (answer) await say(answer);
  } catch (error) {
    console.error(String(error));
    await say(TEXT.failed).catch(() => {});
  }
}
