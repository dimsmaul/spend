// The two bot functions against one in-memory stand-in for the database, storage and chat apps.
import { describe, expect, it } from "bun:test";

import { createHandler as createAppHandler } from "../bot/handler";
import { DAILY_LIMIT } from "../_shared/bot/intake";
import { createHandler } from "./handler";

const USER = { id: "11111111-1111-1111-1111-111111111111", email: "me@example.com", email_confirmed_at: "x", created_at: "2026-11-01T00:00:00Z" };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const toHex = (bytes: ArrayBuffer) => Buffer.from(bytes).toString("hex");

const discordKeys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;

const ENV: Record<string, string> = {
  SUPABASE_URL: "https://p.example",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  OPENROUTER_API_KEY: "sk-test",
};
const PUBLIC_KEY = toHex(await crypto.subtle.exportKey("raw", discordKeys.publicKey));

// What setting up from the app leaves in bot_config.
const configs = (): Row[] => [
  { name: "admin", value: { secret: "admin-secret" } },
  { name: "telegram", value: { token: "123:tg-token", username: "SpendBot", webhook_secret: "tg-secret" } },
  { name: "discord", value: { bot_token: "dbt", client_secret: "cs", app_id: "app1", public_key: PUBLIC_KEY } },
  { name: "whatsapp", value: { token: "wt", phone_number_id: "555", waba_id: "666", app_secret: "wa-secret", number: "628120000", verify_token: "wa-verify" } },
];

// Values a user would paste.
const TG_TOKEN = `123456789:${"a".repeat(35)}`;
const DISCORD_VALUES = { bot_token: "b".repeat(70), client_secret: "c".repeat(32) };
const WA_VALUES = { token: "E".repeat(60), phone_number_id: "1234567", waba_id: "7654321", app_secret: "ab".repeat(16) };

type Row = Record<string, any>;

function world(
  options: {
    ai?: object | null;
    user?: any;
    config?: Row[];
    /** Rows of category_rules (as PostgREST returns them); null: the table does not exist yet. */
    rules?: Row[] | null;
    /** Answers for the platforms' own APIs; return nothing to use the default. */
    platform?: (url: URL, init: any) => Response | undefined;
  } = {},
) {
  const db: Record<string, Row[]> = { bot_config: options.config ?? configs(), bot_links: [], bot_codes: [], bot_events: [], transaction_inbox: [], categories: [{ name: "Kuliner" }, { name: "Lainnya" }] };
  if (options.rules !== null) db.category_rules = options.rules ?? [];
  const files = new Map<string, Uint8Array>();
  const sent: string[] = [];
  const aiCalls: any[] = [];
  const calls: { url: string; init: any }[] = [];
  let userExists = true;

  const matches = (row: Row, params: URLSearchParams) =>
    [...params].every(([key, raw]) => {
      if (key === "select" || key === "limit" || key === "order") return true;
      if (raw.startsWith("eq.")) return String(row[key]) === raw.slice(3);
      if (raw.startsWith("gt.")) return String(row[key]) > raw.slice(3);
      if (raw.startsWith("lt.")) return String(row[key]) < raw.slice(3);
      throw new Error(`filter ${raw}`);
    });

  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    calls.push({ url: url.href, init });
    const body = typeof init.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : init.body;
    if (url.host === "p.example") {
      const path = url.pathname;
      if (path === "/auth/v1/user") return Response.json(options.user ?? USER);
      // The project's first account is USER, so membership is counted from its date.
      if (path === "/auth/v1/admin/users") return Response.json({ users: [USER] });
      if (path.startsWith("/auth/v1/admin/users/")) return userExists ? Response.json(USER) : new Response("", { status: 404 });
      if (path.startsWith("/rest/v1/")) {
        const table = path.slice("/rest/v1/".length);
        if (method === "POST") {
          if (table === "bot_config") db.bot_config = db.bot_config.filter((row) => row.name !== body.name);
          if (table === "bot_events" && db.bot_events.some((e) => e.platform === body.platform && e.event_id === body.event_id)) return new Response("", { status: 409 });
          db[table].push({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...body });
          return new Response(null, { status: 201 });
        }
        const found = db[table].filter((row) => matches(row, url.searchParams));
        if (method === "DELETE") db[table] = db[table].filter((row) => !found.includes(row));
        return Response.json(found);
      }
      if (path === "/storage/v1/object/list/receipts") {
        const names = [...files.keys()]
          .filter((f) => !body.prefix || f.startsWith(`${body.prefix}/`))
          .map((f) => (body.prefix ? f.split("/")[1] : f.split("/")[0]));
        return Response.json([...new Set(names)].map((name) => ({ name })));
      }
      if (path.startsWith("/storage/v1/object/sign/receipts/")) {
        return files.has(path.split("/receipts/")[1]) ? Response.json({ signedURL: "/object/sign/x?token=t" }) : new Response("", { status: 400 });
      }
      if (path === "/storage/v1/object/receipts" && method === "DELETE") {
        body.prefixes.forEach((p: string) => files.delete(p));
        return Response.json([]);
      }
      if (path.startsWith("/storage/v1/object/receipts/")) {
        files.set(path.split("/receipts/")[1], init.body);
        return Response.json({});
      }
    }
    const own = url.host === "p.example" ? undefined : options.platform?.(url, init);
    if (own) return own;
    if (url.host === "openrouter.ai") {
      aiCalls.push(body);
      const answer = options.ai === undefined
        ? { storeName: "Kopi Kita", date: "2026-11-30", total: 47730, category: "Kuliner", items: [{ name: "Kopi", price: 47730 }] }
        : options.ai;
      return answer ? Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] }) : new Response("", { status: 500 });
    }
    if (url.pathname.endsWith("/sendMessage") || url.pathname.endsWith("/555/messages")) {
      sent.push(body.text?.body ?? body.text);
      return Response.json({});
    }
    if (url.pathname.endsWith("/messages/@original")) {
      sent.push(body.content);
      return Response.json({});
    }
    if (url.pathname.endsWith("/getFile")) return Response.json({ result: { file_path: "photos/a.jpg" } });
    if (url.pathname.endsWith("/oauth2/token")) return Response.json({ access_token: "at" });
    if (url.pathname.endsWith("/users/@me")) return Response.json({ id: "d-9", username: "dimas" });
    if (url.pathname === "/v26.0/media-1") return Response.json({ url: "https://lookaside.example/f", file_size: JPEG.length });
    if (url.pathname.includes("/file/bot") || url.host === "cdn.discordapp.com" || url.host === "lookaside.example") return new Response(JPEG);
    return Response.json({});
  }) as typeof fetch;

  const work: Promise<unknown>[] = [];
  const deps = { env: (name: string) => ENV[name],fetch: fakeFetch, background: (p: Promise<unknown>) => void work.push(p) };
  const webhook = createHandler(deps);
  const appHandler = createAppHandler(deps);
  const done = () => Promise.all(work.splice(0));

  const app = async (body: object) => {
    const response = await appHandler(new Request("https://p.example/functions/v1/bot", { method: "POST", headers: { authorization: "Bearer t", apikey: "pk" }, body: JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  const hit = async (route: string, init: RequestInit = {}) => {
    const response = await webhook(new Request(`https://p.example/bot-webhook${route}`, { method: "POST", ...init }));
    await done();
    return response;
  };
  let update = 0;
  const telegram = (message: object, options: { secret?: string; id?: number } = {}) =>
    hit("/telegram", {
      headers: { "x-telegram-bot-api-secret-token": options.secret ?? "tg-secret" },
      body: JSON.stringify({ update_id: options.id ?? ++update, message: { chat: { id: 7, type: "private" }, ...message } }),
    });
  const discordCall = async (interaction: object, tamper = false) => {
    const body = JSON.stringify(interaction);
    const signature = toHex(await crypto.subtle.sign({ name: "Ed25519" }, discordKeys.privateKey, new TextEncoder().encode("123" + body)));
    return hit("/discord", { headers: { "x-signature-ed25519": signature, "x-signature-timestamp": "123" }, body: tamper ? body + " " : body });
  };
  const whatsappCall = async (message: object, { secret = "wa-secret", phone = "555" } = {}) => {
    const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: phone }, messages: [{ from: "628111", id: "wamid.1", ...message }] } }] }] });
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signature = toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
    return hit("/whatsapp", { headers: { "x-hub-signature-256": `sha256=${signature}` }, body });
  };
  /** Presses "connect" in the app and returns the one-time code from the address. */
  const connect = async (platform: string) => {
    const { body } = await app({ action: "connect", platform });
    const url = new URL(body.url);
    return url.searchParams.get("start") ?? url.searchParams.get("state") ?? url.searchParams.get("text")!.slice("link ".length);
  };

  return { db, files, sent, aiCalls, calls, app, hit, telegram, discordCall, whatsappCall, connect, removeUser: () => (userExists = false) };
}

const photo = { photo: [{ file_id: "small", file_size: 10 }, { file_id: "big", file_size: 100 }] };

describe("connect from the app", () => {
  it("is for members only, and only for platforms that are set up", async () => {
    const stranger = world({ user: { ...USER, created_at: "2026-12-05T00:00:00Z" } });
    expect((await stranger.app({ action: "connect", platform: "telegram" })).body.error).toBe("not_allowed");
    const bare = world({ config: configs().filter((row) => row.name !== "telegram") });
    expect((await bare.app({ action: "connect", platform: "telegram" })).body.error).toBe("not_configured");
    expect((await bare.app({ action: "status" })).body.bots.map((b: any) => b.available)).toEqual([false, true, true]);
  });

  it("builds one-tap addresses and stores only a hash of the code", async () => {
    const w = world();
    const urls: string[] = [];
    for (const platform of ["telegram", "discord", "whatsapp"]) urls.push((await w.app({ action: "connect", platform })).body.url);
    expect(urls[0]).toMatch(/^https:\/\/t\.me\/SpendBot\?start=[A-Za-z0-9_-]{32}$/);
    expect(new URL(urls[1]).searchParams.get("integration_type")).toBe("1");
    expect(urls[2]).toStartWith("https://wa.me/628120000?text=link%20");
    expect(JSON.stringify(w.db.bot_codes)).not.toContain(new URL(urls[0]).searchParams.get("start")!);
  });

  it("links with a code exactly once, and unlinks", async () => {
    const w = world();
    const code = await w.connect("telegram");
    await w.telegram({ text: `/start ${code}`, from: { username: "dm" } });
    expect(w.db.bot_links.map((l) => [l.platform, l.chat_id, l.label])).toEqual([["telegram", "7", "@dm"]]);
    await w.telegram({ chat: { id: 8, type: "private" }, text: `/start ${code}` });
    expect(w.db.bot_links).toHaveLength(1);
    expect(w.sent.at(-1)).toContain("kedaluwarsa");
    await w.app({ action: "disconnect", platform: "telegram" });
    expect(w.db.bot_links).toHaveLength(0);
  });

  it("refuses an expired code", async () => {
    const w = world();
    const code = await w.connect("telegram");
    w.db.bot_codes[0].expires_at = "2020-01-01T00:00:00Z";
    await w.telegram({ text: `/start ${code}` });
    expect(w.db.bot_links).toHaveLength(0);
  });
});

describe("who may call the webhook", () => {
  it("rejects wrong secrets and signatures before doing anything", async () => {
    const w = world();
    expect((await w.telegram(photo, { secret: "nope" })).status).toBe(401);
    expect((await w.discordCall({ type: 1 }, true)).status).toBe(401);
    expect((await w.whatsappCall({ type: "image", image: { id: "media-1" } }, { secret: "x" })).status).toBe(401);
    expect((await w.hit("/cleanup", { headers: { "x-admin-secret": "guess" } })).status).toBe(401);
    expect((await w.hit("/telegram")).status).toBe(401);
    expect((await w.hit("/discord")).status).toBe(401);
    // Nothing but the settings was read, and nothing left the server.
    expect(w.calls.filter((c) => !c.url.includes("/rest/v1/bot_config?select=value"))).toHaveLength(0);
  });

  it("rejects the cleanup when there is no password, and every platform that is not set up", async () => {
    const w = world({ config: [] });
    expect((await w.hit("/cleanup", { headers: { "x-admin-secret": "x" } })).status).toBe(401);
    expect((await w.telegram(photo)).status).toBe(401);
    expect((await w.discordCall({ type: 1 })).status).toBe(401);
    expect((await w.whatsappCall({ type: "image", image: { id: "media-1" } })).status).toBe(401);
  });

  it("ignores strangers and group chats without answering or spending", async () => {
    const w = world();
    await w.telegram(photo);
    await w.telegram({ ...photo, chat: { id: 7, type: "group" } });
    await w.whatsappCall({ type: "image", image: { id: "media-1" } });
    expect([w.sent.length, w.aiCalls.length, w.files.size, w.db.transaction_inbox.length]).toEqual([0, 0, 0, 0]);
  });

  it("drops the link of an account that was removed", async () => {
    const w = world();
    await w.telegram({ text: `/start ${await w.connect("telegram")}` });
    w.removeUser();
    await w.telegram(photo);
    expect([w.db.bot_links.length, w.aiCalls.length]).toEqual([0, 0]);
  });

  it("answers the checks Discord and Meta make", async () => {
    const w = world();
    expect(await (await w.discordCall({ type: 1 })).json()).toEqual({ type: 1 });
    const ok = await w.hit("/whatsapp?hub.mode=subscribe&hub.verify_token=wa-verify&hub.challenge=42", { method: "GET" });
    expect(await ok.text()).toBe("42");
  });
});

describe("a photo becomes an inbox draft", () => {
  const linked = async (options: Parameters<typeof world>[0] = {}) => {
    const w = world(options);
    await w.telegram({ text: `/start ${await w.connect("telegram")}` });
    return w;
  };

  it("from Telegram, with the largest size, stored privately", async () => {
    const w = await linked();
    await w.telegram(photo);
    const [draft] = w.db.transaction_inbox;
    expect([draft.source, draft.status, draft.amount, draft.date, draft.category, draft.description]).toEqual(["RECEIPT", "PENDING", 47730, "2026-11-30", "Kuliner", "Kopi Kita"]);
    expect(draft.raw_data.date_guessed).toBe(false);
    expect([...w.files.keys()]).toEqual([draft.raw_data.photo]);
    expect(w.calls.some((c) => c.url.includes("file_id=big"))).toBe(true);
    expect(w.aiCalls[0].messages[1].content[0].image_url.url).toStartWith("data:image/jpeg;base64,");
    expect(w.aiCalls[0].provider).toEqual({ data_collection: "deny" });
    expect(w.sent.at(-1)).toContain("Rp 47.730");
  });

  it("hands the user's category rules to the AI, in priority order", async () => {
    const rules = [
      { pattern: "kopi|cafe", position: 1, categories: { name: "Kuliner" } },
      { pattern: "gone", position: 2, categories: { name: "Deleted" } },
      { pattern: "/bayar/i", position: 3, categories: null },
    ];
    const w = await linked({ rules });
    await w.telegram(photo);
    const system = w.aiCalls[0].messages[0].content as string;
    expect(system).toContain('"/kopi|cafe/i" => "Kuliner"');
    expect(system).not.toContain("gone");
    expect(system).not.toContain("bayar");
    expect(w.db.transaction_inbox).toHaveLength(1);
  });

  it("still reads the receipt when the rules table is not there yet", async () => {
    const w = await linked({ rules: null });
    await w.telegram(photo);
    expect(w.db.transaction_inbox).toHaveLength(1);
    expect(w.aiCalls[0].messages[0].content).not.toContain("category rules");
  });

  it("only once for a repeated delivery", async () => {
    const w = await linked();
    await w.telegram(photo, { id: 99 });
    await w.telegram(photo, { id: 99 });
    expect([w.db.transaction_inbox.length, w.aiCalls.length]).toEqual([1, 1]);
  });

  it("flags a date it could not read, and rejects future ones", async () => {
    for (const date of [null, "2030-01-01", "2026-02-30"]) {
      const w = await linked({ ai: { storeName: "A", date, total: 1000, category: "Nope" } });
      await w.telegram(photo);
      expect([w.db.transaction_inbox[0].raw_data.date_guessed, w.db.transaction_inbox[0].category]).toEqual([true, "Lainnya"]);
      expect(w.sent.at(-1)).toContain("tidak terbaca");
    }
  });

  it("keeps nothing when there is no total or the AI fails", async () => {
    for (const ai of [{ storeName: "A", total: null }, null]) {
      const w = await linked({ ai });
      await w.telegram(photo);
      expect([w.db.transaction_inbox.length, w.files.size]).toEqual([0, 0]);
    }
  });

  it("stops at the daily limit without spending credit", async () => {
    const w = await linked();
    for (let i = 0; i < DAILY_LIMIT; i++) w.db.bot_events.push({ platform: "telegram", event_id: `old${i}`, user_id: USER.id, created_at: new Date().toISOString() });
    await w.telegram(photo);
    expect([w.aiCalls.length, w.sent.at(-1)!.includes("Batas")]).toEqual([0, true]);
  });

  it("from Discord: one tap links, /struk adds, and only Discord's own files are fetched", async () => {
    const w = world();
    const state = await w.connect("discord");
    const page = await w.hit(`/discord/callback?code=abc&state=${state}`, { method: "GET" });
    expect([page.status, w.db.bot_links[0].chat_id]).toEqual([200, "d-9"]);
    const command = (url: string, id: string) => ({ type: 2, id, token: "tk", user: { id: "d-9" }, data: { name: "struk", options: [{ value: "a1" }], resolved: { attachments: { a1: { url, size: 10 } } } } });
    const first = await w.discordCall(command("https://cdn.discordapp.com/x.jpg", "i1"));
    expect(await first.json()).toEqual({ type: 5, data: { flags: 64 } });
    await w.discordCall(command("https://evil.example/x.jpg", "i2"));
    expect(w.db.transaction_inbox).toHaveLength(1);
    expect(w.calls.some((c) => c.url.startsWith("https://evil.example"))).toBe(false);
  });

  it("from WhatsApp: the prefilled message links, a photo adds, other numbers are skipped", async () => {
    const w = world();
    await w.whatsappCall({ type: "text", text: { body: `link ${await w.connect("whatsapp")}` } });
    expect(w.db.bot_links[0].chat_id).toBe("628111");
    await w.whatsappCall({ id: "wamid.2", type: "image", image: { id: "media-1" } }, { phone: "999" });
    expect(w.db.transaction_inbox).toHaveLength(0);
    await w.whatsappCall({ id: "wamid.2", type: "image", image: { id: "media-1" } });
    expect(w.db.transaction_inbox).toHaveLength(1);
  });

  it("shows a photo through a short-lived link, and says when it is gone", async () => {
    const w = await linked();
    await w.telegram(photo);
    const path = w.db.transaction_inbox[0].raw_data.photo;
    expect((await w.app({ action: "photo", path })).body.url).toBe("https://p.example/storage/v1/object/sign/x?token=t");
    w.files.clear();
    expect((await w.app({ action: "photo", path })).body.error).toBe("photo_gone");
    expect((await w.app({ action: "photo", path: "../backgrounds/a.jpg" })).body.error).toBe("invalid_input");
  });
});

describe("setting up from the app", () => {
  const stored = (w: ReturnType<typeof world>, name: string) => w.db.bot_config.find((row) => row.name === name)?.value;
  const telegramApi = (username: string, hookOk = true) => (url: URL) => {
    if (url.pathname.endsWith("/getMe")) return Response.json({ result: { username } });
    if (url.pathname.endsWith("/setWebhook")) return new Response("{}", { status: hookOk ? 200 : 400 });
  };

  it("Telegram: one token is enough, and it never comes back to the app", async () => {
    const w = world({ config: [], platform: telegramApi("NewBot") });
    const result = await w.app({ action: "setup", platform: "telegram", values: { token: ` ${TG_TOKEN} ` } });
    expect(result.body.url).toStartWith("https://t.me/NewBot?start=");
    const hook = JSON.parse(w.calls.find((c) => c.url.endsWith("/setWebhook"))!.init.body);
    expect([hook.url, hook.secret_token]).toEqual(["https://p.example/functions/v1/bot-webhook/telegram", stored(w, "telegram").webhook_secret]);
    expect(stored(w, "telegram").webhook_secret).toHaveLength(64);
    const status = await w.app({ action: "status" });
    expect(JSON.stringify([result.body, status.body])).not.toContain(TG_TOKEN);
    expect(status.body.bots[0].available).toBe(true);
  });

  it("Telegram: a bad token or a refused webhook changes nothing", async () => {
    const shape = world({ config: [] });
    expect((await shape.app({ action: "setup", platform: "telegram", values: { token: "abc" } })).body.error).toBe("bad_token");
    expect(shape.calls.some((c) => c.url.includes("api.telegram.org"))).toBe(false);
    const refused = world({ platform: telegramApi("NewBot", false) });
    expect((await refused.app({ action: "setup", platform: "telegram", values: { token: TG_TOKEN } })).body.error).toBe("platform_failed");
    expect(stored(refused, "telegram").username).toBe("SpendBot");
    const wrong = world({ platform: () => new Response("no", { status: 401 }) });
    expect((await wrong.app({ action: "setup", platform: "telegram", values: { token: TG_TOKEN } })).body.error).toBe("bad_token");
  });

  it("Telegram: another bot drops the old links, the same bot keeps them", async () => {
    for (const [username, left] of [["SpendBot", 1], ["OtherBot", 0]] as const) {
      const w = world({ platform: telegramApi(username) });
      w.db.bot_links.push({ id: "l", platform: "telegram", chat_id: "7", user_id: USER.id });
      await w.app({ action: "setup", platform: "telegram", values: { token: TG_TOKEN } });
      expect(w.db.bot_links).toHaveLength(left);
    }
  });

  const discordApi = (extra: { redirects?: string[]; secretOk?: boolean } = {}) => (url: URL, init: any) => {
    if (url.host !== "discord.com") return;
    if (url.pathname.endsWith("/oauth2/token")) return new Response("{}", { status: extra.secretOk === false ? 401 : 200 });
    if (url.pathname.endsWith("/applications/@me") && !init.method?.match(/PATCH/)) {
      return Response.json({ id: "app9", verify_key: PUBLIC_KEY, redirect_uris: extra.redirects, integration_types_config: { "0": {} } });
    }
    return Response.json({});
  };

  it("Discord: reads id and key itself, registers, and asks only for the redirect address", async () => {
    const w = world({ config: [], platform: discordApi() });
    const result = await w.app({ action: "setup", platform: "discord", values: DISCORD_VALUES });
    expect(result.body).toEqual({ manual: [{ name: "redirect_url", value: "https://p.example/functions/v1/bot-webhook/discord/callback" }] });
    expect(stored(w, "discord")).toMatchObject({ app_id: "app9", public_key: PUBLIC_KEY });
    const patch = JSON.parse(w.calls.find((c) => c.init.method === "PATCH")!.init.body);
    expect(patch.interactions_endpoint_url).toBe("https://p.example/functions/v1/bot-webhook/discord");
    expect(Object.keys(patch.integration_types_config)).toEqual(["0", "1"]);
    expect(w.calls.some((c) => c.init.method === "PUT" && c.url.endsWith("/applications/app9/commands"))).toBe(true);
  });

  it("Discord: connects straight away when the redirect is there, and checks the secret", async () => {
    const ready = world({ config: [], platform: discordApi({ redirects: ["https://p.example/functions/v1/bot-webhook/discord/callback"] }) });
    expect((await ready.app({ action: "setup", platform: "discord", values: DISCORD_VALUES })).body.url).toStartWith("https://discord.com/oauth2/authorize?client_id=app9");
    const wrong = world({ config: [], platform: discordApi({ secretOk: false }) });
    expect((await wrong.app({ action: "setup", platform: "discord", values: DISCORD_VALUES })).body.error).toBe("bad_secret");
    expect(wrong.db.bot_config).toHaveLength(0);
  });

  const metaApi = (extra: { hookOk?: boolean; proofError?: boolean } = {}) => (url: URL, init: any) => {
    if (url.host !== "graph.facebook.com") return;
    if (url.pathname.endsWith("/subscribed_apps")) return new Response("{}", { status: extra.hookOk === false ? 400 : 200 });
    if (extra.proofError) return Response.json({ error: { message: "Invalid appsecret_proof" } }, { status: 400 });
    return Response.json({ display_phone_number: "+62 812-3456" });
  };

  it("WhatsApp: finds the number, sets the webhook and connects", async () => {
    const w = world({ config: [], platform: metaApi() });
    const result = await w.app({ action: "setup", platform: "whatsapp", values: WA_VALUES });
    expect(result.body.url).toStartWith("https://wa.me/628123456?text=link%20");
    const [first, second] = w.calls.filter((c) => c.url.endsWith("/7654321/subscribed_apps"));
    expect(first.init.body).toBeUndefined();
    expect(JSON.parse(second.init.body)).toEqual({ override_callback_uri: "https://p.example/functions/v1/bot-webhook/whatsapp", verify_token: stored(w, "whatsapp").verify_token });
  });

  it("WhatsApp: falls back to manual steps, and rejects a wrong app secret", async () => {
    const manual = world({ config: [], platform: metaApi({ hookOk: false }) });
    const result = await manual.app({ action: "setup", platform: "whatsapp", values: WA_VALUES });
    expect(result.body.manual.map((step: any) => step.name)).toEqual(["callback_url", "verify_token"]);
    expect(result.body.manual[1].value).toBe(stored(manual, "whatsapp").verify_token);
    const wrong = world({ config: [], platform: metaApi({ proofError: true }) });
    expect((await wrong.app({ action: "setup", platform: "whatsapp", values: WA_VALUES })).body.error).toBe("bad_secret");
    expect(wrong.db.bot_config).toHaveLength(0);
  });
});

describe("cleanup", () => {
  const admin = { headers: { "x-admin-secret": "admin-secret" } };

  it("removes photos older than 7 days and keeps newer ones", async () => {
    const w = world();
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    for (const ago of [0, 6, 7, 8, 30]) w.files.set(`${day(ago)}/f${ago}.jpg`, JPEG);
    expect(await (await w.hit("/cleanup", admin)).json()).toEqual({ removed: 2 });
    expect([...w.files.keys()].map((f) => f.split("/")[1])).toEqual(["f0.jpg", "f6.jpg", "f7.jpg"]);
  });
});
