// What every platform does with a message: link a chat, or turn a photo into an inbox draft.
import { resolveAi } from "../ai.ts";
import type { Deps } from "../gate.ts";
import { readRules } from "../category-rules.ts";
import { extractReceipt, readCategories } from "../receipt-ai.ts";
import type { Platform } from "./config.ts";
import { BUCKET, eq, service, sha256 } from "./db.ts";

export const MAX_BYTES = 8 * 1024 * 1024;
/** Per account in 24 hours: a cap on what one chat can spend on the AI. */
export const DAILY_LIMIT = 50;

export const TEXT = {
  linked: "Terhubung. Kirim foto struk ke sini, nanti masuk ke Inbox di app.",
  badCode: "Kode tidak berlaku atau sudah kedaluwarsa. Tekan Hubungkan lagi di app.",
  notLinked: "Chat ini belum terhubung. Buka app, lalu Profile > Bot > Hubungkan.",
  sendPhoto: "Kirim foto struknya (JPG, PNG, atau WebP).",
  received: "Struk diterima, sedang dibaca...",
  tooBig: "Fotonya terlalu besar. Maksimal 8 MB.",
  badType: "Format tidak didukung. Kirim foto JPG, PNG, atau WebP.",
  limit: `Batas ${DAILY_LIMIT} struk per 24 jam sudah tercapai. Coba lagi besok.`,
  noTotal: "Total tidak terbaca, jadi tidak dimasukkan. Kirim foto yang lebih jelas, atau catat manual di app.",
  failed: "Struk gagal diproses. Coba kirim lagi nanti.",
};

/**
 * The user's category rules, in priority order, as hints for the AI. They are an extra: a table that
 * is missing or a failed read gives no rules, and the receipt is read as before.
 */
async function readCategoryRules(db: ReturnType<typeof service>, categories: string[]) {
  try {
    const response = await db.json(
      "/rest/v1/category_rules?select=pattern,position,categories(name)&order=position.asc&limit=100",
      "GET",
    );
    if (!response.ok) return [];
    const rows = (await response.json()) as { pattern: string; categories: { name: string } | null }[];
    return readRules(
      rows.map((row) => ({ category: row.categories?.name, pattern: row.pattern })),
      categories,
    );
  } catch {
    return [];
  }
}

export interface Link {
  id: string;
  user_id: string;
}

/** Uses up a one-time code and ties the chat to the account that asked for it. */
export async function linkChat(
  deps: Deps,
  platform: Platform,
  code: string,
  chatId: string,
  label: string,
): Promise<boolean> {
  const db = service(deps);
  // Deleting and returning in one step means a code works only once.
  const response = await db.must(
    `/rest/v1/bot_codes?code_hash=${eq(await sha256(code))}&platform=${eq(platform)}` +
      `&expires_at=gt.${new Date().toISOString()}`,
    "DELETE",
    undefined,
    { Prefer: "return=representation" },
  );
  const [row] = await response.json();
  if (!row) return false;
  // One chat per account and one account per chat: whatever was there before is replaced.
  await db.must(`/rest/v1/bot_links?platform=${eq(platform)}&chat_id=${eq(chatId)}`, "DELETE");
  await db.must(`/rest/v1/bot_links?platform=${eq(platform)}&user_id=${eq(row.user_id)}`, "DELETE");
  await db.must("/rest/v1/bot_links", "POST", {
    user_id: row.user_id,
    platform,
    chat_id: chatId,
    label: label.slice(0, 100),
  });
  return true;
}

/** The link of a chat, or null. A link whose account was removed is dropped. */
export async function findLink(deps: Deps, platform: Platform, chatId: string): Promise<Link | null> {
  const db = service(deps);
  const response = await db.must(
    `/rest/v1/bot_links?select=id,user_id&platform=${eq(platform)}&chat_id=${eq(chatId)}`,
    "GET",
  );
  const [link] = await response.json();
  if (!link) return null;
  const user = await db.request(`/auth/v1/admin/users/${link.user_id}`);
  if (user.status === 404) {
    await db.must(`/rest/v1/bot_links?id=${eq(link.id)}`, "DELETE");
    return null;
  }
  if (!user.ok) throw new Error(`user lookup -> ${user.status}`);
  return link;
}

/** The real type, from the first bytes: what the chat app claims is not trusted. */
export function imageType(bytes: Uint8Array): { mime: string; ext: string } | null {
  const starts = (signature: number[], at = 0) => signature.every((b, i) => bytes[at + i] === b);
  if (starts([0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (starts([0x89, 0x50, 0x4e, 0x47])) return { mime: "image/png", ext: "png" };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const today = (deps: Deps) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: deps.env("BOT_TIMEZONE") || "Asia/Jakarta" })
    .format(new Date());

/** A real calendar date that is not in the future, or null. */
function readDate(value: unknown, latest: string): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > latest) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/**
 * A positive amount, to the cent. A string may carry thousands separators; a last "." or ","
 * with one or two digits is the decimal point ("12.500" is 12500, "12.50" is 12.5).
 */
export const readMoney = (value: unknown) => {
  let amount = value;
  if (typeof value === "string") {
    const decimal = value.match(/[.,](\d{1,2})\s*$/);
    const whole = (decimal ? value.slice(0, decimal.index) : value).replace(/\D/g, "");
    amount = whole || decimal ? Number(`${whole || "0"}.${decimal?.[1] ?? "0"}`) : NaN;
  }
  return typeof amount === "number" && Number.isFinite(amount) && amount > 0 && amount < 1e12
    ? Math.round(amount * 100) / 100
    : 0;
};

/**
 * Reads one photo into an inbox draft and returns what to tell the sender. Null means this
 * delivery was already handled. `download` runs only after the message is accepted.
 */
export async function addReceipt(
  deps: Deps,
  platform: Platform,
  link: Link,
  eventId: string,
  download: () => Promise<Uint8Array>,
): Promise<string | null> {
  const db = service(deps);
  const claimed = await db.json("/rest/v1/bot_events", "POST", {
    platform,
    event_id: eventId,
    user_id: link.user_id,
  });
  if (claimed.status === 409) return null;
  if (!claimed.ok) throw new Error(`bot_events -> ${claimed.status}`);

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const counted = await db.must(
    `/rest/v1/bot_events?select=event_id&user_id=${eq(link.user_id)}&created_at=gt.${since}` +
      `&limit=${DAILY_LIMIT + 1}`,
    "GET",
  );
  if ((await counted.json()).length > DAILY_LIMIT) return TEXT.limit;

  const ai = await resolveAi(deps);
  if (!ai) throw new Error("not_configured");
  const bytes = await download();
  if (bytes.length > MAX_BYTES) return TEXT.tooBig;
  const type = imageType(bytes);
  if (!type) return TEXT.badType;

  // One folder per day, so the cleanup can tell the age from the path.
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${type.ext}`;
  const uploaded = await db.request(`/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { "Content-Type": type.mime },
    body: bytes as BodyInit,
  });
  if (!uploaded.ok) throw new Error(`upload -> ${uploaded.status}`);
  const discard = () => db.json(`/storage/v1/object/${BUCKET}`, "DELETE", { prefixes: [path] });

  try {
    const rows = await db.must("/rest/v1/categories?select=name", "GET");
    const categories = readCategories((await rows.json()).map((row: { name: string }) => row.name));
    const rules = await readCategoryRules(db, categories);
    const answer = await extractReceipt(
      deps,
      ai,
      { imageUrl: `data:${type.mime};base64,${toBase64(bytes)}` },
      categories,
      rules,
    );
    if (answer instanceof Response) {
      await discard();
      return TEXT.failed;
    }

    const amount = readMoney(answer.total);
    if (!amount) {
      await discard();
      return TEXT.noTotal;
    }
    const latest = today(deps);
    const date = readDate(answer.date, latest);
    const store = (typeof answer.storeName === "string" ? answer.storeName.trim() : "").slice(0, 200);
    const category = categories.includes(answer.category as string)
      ? (answer.category as string)
      : "Lainnya";
    const items = (Array.isArray(answer.items) ? answer.items : [])
      .map((item: any) => ({ name: String(item?.name ?? "").slice(0, 200), price: readMoney(item?.price) }))
      .filter((item) => item.name && item.price)
      .slice(0, 100);

    await db.must("/rest/v1/transaction_inbox", "POST", {
      source: "RECEIPT",
      description: store || "Struk",
      amount,
      // The inbox needs a date. A guessed one is flagged, and the app says so before approval.
      date: date ?? latest,
      category,
      status: "PENDING",
      raw_data: { bot: platform, photo: path, date_guessed: !date, items },
    });
    const rupiah = `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(amount)}`;
    return [
      "Masuk ke Inbox:",
      `${store || "Struk"}`,
      `${rupiah} - ${category}`,
      date ? `Tanggal ${date}` : `Tanggal tidak terbaca, diisi hari ini (${latest}). Cek sebelum approve.`,
      "Approve di app untuk mencatatnya.",
    ].join("\n");
  } catch (error) {
    await discard();
    throw error;
  }
}
