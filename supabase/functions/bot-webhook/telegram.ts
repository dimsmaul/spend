import { botConfig } from "../_shared/bot/config.ts";
import { addReceipt, findLink, linkChat, MAX_BYTES, TEXT } from "../_shared/bot/intake.ts";
import { fail, reply } from "../_shared/gate.ts";
import type { BotDeps } from "./handler.ts";
import { same } from "./verify.ts";

const API = "https://api.telegram.org";

export async function telegram(request: Request, deps: BotDeps): Promise<Response> {
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  // Without the header there is nothing to check, so the database is not even read.
  const bot = secret ? await botConfig(deps, "telegram") : null;
  if (!bot || !same(secret, bot.webhook_secret)) return fail(401, "bad_signature");
  const update: any = await request.json().catch(() => null);
  const message = update?.message;
  // Private chats only: in a group, everyone there would be writing into the inbox.
  if (message?.chat?.type === "private") {
    // Update numbers are counted per bot, so the bot's name is part of the id.
    deps.background(handleMessage(deps, bot.token, `${bot.username}:${update.update_id}`, message));
  }
  // Answered at once; Telegram resends an update that takes too long.
  return reply(200, { ok: true });
}

async function handleMessage(deps: BotDeps, token: string, eventId: string, message: any) {
  const chatId = String(message.chat.id);
  const say = (text: string) =>
    deps.fetch(`${API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });

  try {
    const code = /^\/start\s+([A-Za-z0-9_-]{20,64})$/.exec(message.text ?? "")?.[1];
    if (code) {
      const label = message.from?.username ? `@${message.from.username}` : (message.from?.first_name ?? "");
      await say((await linkChat(deps, "telegram", code, chatId, label)) ? TEXT.linked : TEXT.badCode);
      return;
    }

    const link = await findLink(deps, "telegram", chatId);
    // Strangers who find the bot get no answer at all.
    if (!link) return;

    // Telegram lists a photo in several sizes, the largest last.
    const file = message.photo?.at(-1) ??
      (message.document?.mime_type?.startsWith("image/") ? message.document : null);
    if (!file) return void (await say(TEXT.sendPhoto));
    if (file.file_size > MAX_BYTES) return void (await say(TEXT.tooBig));

    const answer = await addReceipt(deps, "telegram", link, eventId, async () => {
      await say(TEXT.received);
      const info = await deps.fetch(`${API}/bot${token}/getFile?file_id=${encodeURIComponent(file.file_id)}`);
      const path = (await info.json())?.result?.file_path;
      if (!info.ok || !path) throw new Error("telegram getFile failed");
      const download = await deps.fetch(`${API}/file/bot${token}/${path}`);
      if (!download.ok) throw new Error(`telegram download -> ${download.status}`);
      return new Uint8Array(await download.arrayBuffer());
    });
    if (answer) await say(answer);
  } catch (error) {
    // The bot token is part of Telegram's addresses, so it is cut out of anything logged.
    console.error(String(error).replaceAll(token, "***"));
    await say(TEXT.failed).catch(() => {});
  }
}
