// The AI settings, and the AI functions running on each provider with the real Anthropic SDK
// against a fake network.
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "bun:test";

import { extractReceipt } from "../_shared/receipt-ai";
import { createHandler as createAdvisor } from "../advisor/handler";
import { createHandler } from "./handler";

const USER = { id: "u", email: "me@example.com", email_confirmed_at: "x", created_at: "2026-11-01T00:00:00Z" };
const OR_KEY = `sk-or-v1-${"a".repeat(40)}`;
const ANT_KEY = `sk-ant-${"b".repeat(40)}`;

type Row = Record<string, any>;

function world(
  options: { settings?: object; user?: object; anthropic?: () => Response; dbDown?: boolean } = {},
) {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://p.example",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    OPENROUTER_API_KEY: "secret-openrouter-key",
    ADVISOR_ALLOWED_EMAILS: "me@example.com",
  };
  let config: Row[] = options.settings ? [{ name: "ai", value: options.settings }] : [];
  const calls: { url: string; headers: Headers; body: any }[] = [];

  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    if (url.endsWith("/auth/v1/user")) return Response.json(options.user ?? USER);
    // The project's first account is USER, so membership is counted from its date.
    if (url.includes("/auth/v1/admin/users?")) return Response.json({ users: [USER] });
    if (url.includes("/rest/v1/bot_config")) {
      if (options.dbDown) return new Response("", { status: 500 });
      if (init.method === "POST") {
        config = [body];
        return new Response(null, { status: 201 });
      }
      return Response.json(config);
    }
    // The SDK passes a Headers object, plain calls a record. It is read as given: copying it with
    // the fake browser's Headers class loses the values.
    const given: any = init.headers ?? {};
    const headers = typeof given.get === "function" ? given : new Headers(given);
    calls.push({ url, headers, body });
    if (url.startsWith("https://api.anthropic.com")) {
      return options.anthropic?.() ?? Response.json(
        url.includes("/v1/models/")
          ? { id: "claude-haiku-5-5", type: "model" }
          : {
            id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5",
            content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: ' {"total": 5000} ' }],
            stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 },
          },
      );
    }
    if (url.endsWith("/api/v1/key")) return new Response("{}", { status: init.headers.Authorization.includes(OR_KEY) ? 200 : 401 });
    return Response.json({ choices: [{ message: { content: "from openrouter" } }] });
  }) as typeof fetch;

  const deps = {
    env: (name: string) => env[name],
    fetch: fakeFetch,
    // The web app's test setup fakes a browser, which the SDK refuses by default. The functions
    // run on a server, so only this test allows it.
    anthropic: (apiKey: string) =>
      new Anthropic({ apiKey, fetch: fakeFetch, maxRetries: 0, dangerouslyAllowBrowser: true }),
  };
  const send = async (handler: (r: Request) => Promise<Response>, body: object) => {
    const response = await handler(new Request("https://fn.example", { method: "POST", headers: { authorization: "Bearer t", apikey: "pk" }, body: JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  return {
    deps,
    calls,
    saved: () => config[0]?.value,
    settings: (body: object) => send(createHandler(deps), body),
    ask: (body: object) => send(createAdvisor(deps), body),
  };
}

describe("AI settings", () => {
  it("are for members only", async () => {
    const w = world({ user: { ...USER, created_at: "2026-12-05T00:00:00Z" } });
    expect((await w.settings({ action: "status" })).body.error).toBe("not_allowed");
  });

  it("start on OpenRouter with the existing secret, and never return a key", async () => {
    const w = world({ settings: { provider: "anthropic", anthropic_key: ANT_KEY } });
    const { body } = await w.settings({ action: "status" });
    expect(body.provider).toBe("anthropic");
    expect(body.providers.map((p: any) => [p.id, p.model, p.hasKey])).toEqual([
      ["openrouter", "deepseek/deepseek-v4.1-flash-1017", true],
      ["anthropic", "claude-haiku-5-5", true],
    ]);
    expect(JSON.stringify(body)).not.toContain(ANT_KEY);
    expect((await world().settings({ action: "status" })).body.provider).toBe("openrouter");
  });

  it("checks a pasted key with the provider before saving it", async () => {
    const w = world();
    expect((await w.settings({ action: "save", provider: "anthropic", key: ` ${ANT_KEY} ` })).status).toBe(200);
    expect(w.saved()).toEqual({ provider: "anthropic", anthropic_key: ANT_KEY });
    expect(w.calls[0].url).toBe("https://api.anthropic.com/v1/models/claude-haiku-5-5");
    // This SDK version sends the key as a bearer token.
    expect(w.calls[0].headers.get("authorization")).toBe(`Bearer ${ANT_KEY}`);
    // switching back keeps both keys
    await w.settings({ action: "save", provider: "openrouter", key: OR_KEY });
    await w.settings({ action: "save", provider: "anthropic" });
    expect(w.saved()).toEqual({ provider: "anthropic", anthropic_key: ANT_KEY, openrouter_key: OR_KEY });
  });

  it("saves nothing for a missing or refused key", async () => {
    const none = world();
    expect((await none.settings({ action: "save", provider: "anthropic" })).body.error).toBe("no_key");
    expect((await none.settings({ action: "save", provider: "openrouter", key: `sk-or-v1-${"z".repeat(40)}` })).body.error).toBe("bad_key");
    const refused = world({ anthropic: () => Response.json({ type: "error", error: { type: "authentication_error", message: "no" } }, { status: 401 }) });
    expect((await refused.settings({ action: "save", provider: "anthropic", key: ANT_KEY })).body.error).toBe("bad_key");
    expect([none.saved(), refused.saved()]).toEqual([undefined, undefined]);
  });
});

describe("calls on the chosen provider", () => {
  const onAnthropic = { provider: "anthropic", anthropic_key: ANT_KEY };

  it("sends a question to Claude through the SDK, without sampling settings", async () => {
    const w = world({ settings: onAnthropic });
    const result = await w.ask({ message: "q", context: "data", history: [{ role: "model", text: "old" }, { role: "user", text: "hi" }, { role: "model", text: "yo" }] });
    expect(result.body).toEqual({ reply: '{"total": 5000}' });
    const [call] = w.calls;
    expect(call.url).toBe("https://api.anthropic.com/v1/messages");
    expect(call.body.model).toBe("claude-haiku-5-5");
    expect(call.body.system).toContain("financial assistant");
    expect(call.body.messages.map((m: any) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(Object.keys(call.body).sort()).toEqual(["max_tokens", "messages", "model", "system"]);
  });

  it("sends a receipt photo as an image block with low effort and no temperature", async () => {
    const w = world({ settings: onAnthropic });
    const ai = { provider: "anthropic" as const, key: ANT_KEY, model: "claude-haiku-5-5" };
    expect(await extractReceipt(w.deps, ai, { imageUrl: "data:image/png;base64,QUJD" }, ["Lainnya"])).toEqual({ total: 5000 });
    const { body } = w.calls[0];
    expect(body.messages[0].content).toEqual([{ type: "image", source: { type: "base64", media_type: "image/png", data: "QUJD" } }]);
    expect(body.output_config).toEqual({ effort: "low" });
    expect(body.temperature).toBeUndefined();
  });

  it("turns Claude's errors and refusals into the app's codes", async () => {
    for (const [status, expected] of [[402, "no_credit"], [429, "rate_limited"], [401, "provider_error"], [529, "provider_error"]] as const) {
      const w = world({ settings: onAnthropic, anthropic: () => Response.json({ type: "error", error: { type: "x", message: "secret detail" } }, { status }) });
      expect((await w.ask({ message: "q" })).body.error).toBe(expected);
    }
    const refusal = world({ settings: onAnthropic, anthropic: () => Response.json({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: "no" }], stop_reason: "refusal", usage: { input_tokens: 1, output_tokens: 1 } }) });
    expect((await refusal.ask({ message: "q" })).body.error).toBe("empty_answer");
  });

  it("keeps using OpenRouter, with the secret, when nothing was chosen", async () => {
    const w = world();
    expect((await w.ask({ message: "q" })).body).toEqual({ reply: "from openrouter" });
    expect(w.calls[0].headers.get("authorization")).toBe("Bearer secret-openrouter-key");
    expect(w.calls[0].body.provider).toEqual({ data_collection: "deny" });
  });

  it("sends nothing anywhere when the choice cannot be read or has no key", async () => {
    const down = world({ dbDown: true });
    expect((await down.ask({ message: "q" })).body.error).toBe("failed");
    const keyless = world({ settings: { provider: "anthropic" } });
    expect((await keyless.ask({ message: "q" })).body.error).toBe("not_configured");
    expect([...down.calls, ...keyless.calls]).toHaveLength(0);
  });
});
