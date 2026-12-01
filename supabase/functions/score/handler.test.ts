import { describe, expect, it } from "bun:test";
import { createHandler, parseRating } from "./handler";

const env: Record<string, string> = {
  SUPABASE_URL: "https://project.example",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  OPENROUTER_API_KEY: "sk-or-test",
  ADVISOR_ALLOWED_EMAILS: "owner@example.com",
};

const ANSWER = '```json\n{"score": 72.4, "summary": "Cukup sehat.", "strengths": ["Menabung"], "improvements": []}\n```';

function setup(options: { email?: string; answer?: string } = {}) {
  const rows: any[] = [];
  let aiCalls = 0;
  const fakeFetch = (async (input: any, init: any) => {
    const url = String(input);
    if (url.includes("/rest/v1/bot_config")) return Response.json([]);
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({ email: options.email ?? "owner@example.com", email_confirmed_at: "2026-01-01" });
    }
    if (url.includes("/rest/v1/financial_scores")) {
      if (init.method === "POST") {
        rows.push(JSON.parse(init.body));
        return new Response(null, { status: 201 });
      }
      const period = new URL(url).searchParams.get("period")?.slice(3);
      return Response.json(period ? rows.filter((row) => row.period === period) : rows);
    }
    aiCalls++;
    return Response.json({ choices: [{ message: { content: options.answer ?? ANSWER } }] });
  }) as typeof fetch;
  const handle = createHandler({ env: (name) => env[name], fetch: fakeFetch });
  const ask = (body: unknown) =>
    handle(
      new Request("https://fn.example", {
        method: "POST",
        headers: { authorization: "Bearer t", apikey: "pk" },
        body: JSON.stringify(body),
      }),
    );
  return { ask, rows, aiCalls: () => aiCalls };
}

const generate = { action: "generate", period: "2026-11", facts: { income: 100 } };

describe("monthly score", () => {
  it("rates a month once, stores it and does not ask the AI again", async () => {
    const { ask, rows, aiCalls } = setup();
    const first = await (await ask(generate)).json();
    expect(first.score.score).toBe(72);
    expect(rows[0].facts).toEqual({ income: 100 });

    await ask(generate);
    expect(aiCalls()).toBe(1);
    expect(rows.length).toBe(1);

    const list = await (await ask({ action: "list" })).json();
    expect(list.scores.length).toBe(1);
  });

  it("stores nothing when the answer is unusable", async () => {
    const { ask, rows } = setup({ answer: "I cannot rate this." });
    const response = await ask(generate);
    expect([response.status, (await response.json()).error]).toEqual([502, "bad_answer"]);
    expect(rows).toEqual([]);
  });

  it("refuses bad input and strangers without spending credit", async () => {
    const { ask, aiCalls } = setup();
    for (const body of [{ ...generate, period: "2026-13" }, { ...generate, facts: "x" }, { action: "delete" }]) {
      expect((await ask(body)).status).toBe(400);
    }
    const stranger = setup({ email: "else@example.com" });
    expect((await stranger.ask(generate)).status).toBe(403);
    expect(aiCalls() + stranger.aiCalls()).toBe(0);
  });

  it("only accepts a score between 0 and 100 with a summary", () => {
    expect(parseRating('{"score": 101, "summary": "x"}')).toBeNull();
    expect(parseRating('{"score": 50, "summary": " "}')).toBeNull();
    expect(parseRating('{"score": 50, "summary": "ok", "strengths": [1, "a"]}')?.strengths).toEqual(["a"]);
  });
});
