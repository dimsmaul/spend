// The rates job against a fake database and a fake Frankfurter. Made-up rates only.
import { describe, expect, it } from "bun:test";

import { API, FIRST_DAY, createHandler, parseCurrencies, parseRates, refreshRates } from "./handler";

const ENV: Record<string, string> = { SUPABASE_URL: "https://p.example", SUPABASE_SERVICE_ROLE_KEY: "service" };
type Row = Record<string, any>;

function world(options: { saved?: Row[]; base?: string; failFor?: string } = {}) {
  const rates: Row[] = options.saved ?? [];
  const asked: string[] = [];
  const fetch = async (input: string | URL, init: any = {}) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.origin === "https://p.example") {
      const table = url.pathname.replace("/rest/v1/", "");
      if (table === "bot_config") return json([{ value: { secret: "admin-secret" } }]);
      if (table === "app_settings") return json(options.base ? [{ value: { base: options.base } }] : []);
      if (table === "exchange_rates" && (init.method ?? "GET") === "GET") {
        const currency = url.searchParams.get("currency")!.slice(3);
        const mine = rates.filter((r) => r.currency === currency).sort((a, b) => b.date.localeCompare(a.date));
        return json(mine.slice(0, 1).map((r) => ({ date: r.date })));
      }
      if (table === "exchange_rates" && init.method === "POST") {
        for (const row of JSON.parse(init.body)) {
          const i = rates.findIndex((r) => r.base === row.base && r.currency === row.currency && r.date === row.date);
          if (i >= 0) rates[i] = row;
          else rates.push(row);
        }
        return json([], 201);
      }
    }
    if (String(input).startsWith(`${API}/currencies`)) {
      return json([{ iso_code: "IDR" }, { iso_code: "USD" }, { iso_code: "XTS" }, { iso_code: "bad" }]);
    }
    if (String(input).startsWith(`${API}/rates`)) {
      asked.push(url.search);
      const base = url.searchParams.get("base")!;
      if (base === options.failFor) return json({ status: 422 }, 422);
      const quote = url.searchParams.get("quotes")!;
      return json([
        { date: "2026-11-06", base, quote, rate: 100.5 },
        { date: "2026-11-09", base, quote, rate: 101 },
        { date: "2026-11-09", base, quote: "EUR", rate: 9 }, // another quote: ignored
      ]);
    }
    throw new Error(`unexpected ${input}`);
  };
  return { deps: { env: (name: string) => ENV[name], fetch: fetch as typeof globalThis.fetch }, rates, asked };
}

describe("parseRates", () => {
  it("keeps well-formed rows of the asked pair only", () => {
    const rows = parseRates(
      [
        { date: "2026-11-09", base: "USD", quote: "IDR", rate: 16100.5 },
        { date: "2026-11-09", base: "USD", quote: "EUR", rate: 0.9 },
        { date: "09-11-2026", base: "USD", quote: "IDR", rate: 1 },
        { date: "2026-11-10", base: "USD", quote: "IDR", rate: 0 },
        { date: "2026-11-10", base: "USD", quote: "IDR", rate: "16000" },
        null,
      ],
      "USD",
      "IDR",
    );
    expect(rows).toEqual([{ base: "IDR", currency: "USD", date: "2026-11-09", rate: 16100.5, source: "BI" }]);
  });

  it("reads an error body as no rows", () => {
    expect(parseRates({ status: 422, message: "invalid currency" }, "USD", "IDR")).toEqual([]);
    expect(parseCurrencies({ status: 500 })).toEqual([]);
  });
});

describe("refreshRates", () => {
  it("loads the whole history of a currency it has never saved, and skips the base", async () => {
    const w = world();
    const result = await refreshRates(w.deps, "2026-11-10");
    expect(result).toEqual({ base: "IDR", currencies: 2, saved: 4, failed: [] });
    expect(w.asked).toEqual([
      `?base=USD&quotes=IDR&providers=BI&from=${FIRST_DAY}&to=2026-11-10`,
      `?base=XTS&quotes=IDR&providers=BI&from=${FIRST_DAY}&to=2026-11-10`,
    ]);
    expect(w.rates.filter((r) => r.currency === "USD").map((r) => [r.date, r.rate])).toEqual([
      ["2026-11-06", 100.5],
      ["2026-11-09", 101],
    ]);
  });

  it("starts again from the last saved day, without duplicating it", async () => {
    const w = world({ saved: [{ base: "IDR", currency: "USD", date: "2026-11-09", rate: 99, source: "BI" }] });
    await refreshRates(w.deps, "2026-11-10");
    expect(w.asked[0]).toBe("?base=USD&quotes=IDR&providers=BI&from=2026-11-09&to=2026-11-10");
    expect(w.rates.filter((r) => r.currency === "USD" && r.date === "2026-11-09")).toEqual([
      { base: "IDR", currency: "USD", date: "2026-11-09", rate: 101, source: "BI" },
    ]);
  });

  it("quotes in the saved base currency", async () => {
    const w = world({ base: "USD" });
    const result = await refreshRates(w.deps, "2026-11-10");
    expect(result.base).toBe("USD");
    expect(w.asked.map((q) => new URLSearchParams(q).get("base"))).toEqual(["IDR", "XTS"]);
    expect(w.rates.every((r) => r.base === "USD")).toBe(true);
  });

  it("carries on past a currency that fails", async () => {
    const w = world({ failFor: "USD" });
    const result = await refreshRates(w.deps, "2026-11-10");
    expect(result.failed).toEqual(["USD"]);
    expect(result.saved).toBe(2);
  });
});

describe("handler", () => {
  const post = (secret?: string) =>
    new Request("https://p.example/functions/v1/fx-rates", {
      method: "POST",
      headers: secret ? { "x-admin-secret": secret } : {},
    });

  it("refuses a caller without the admin password", async () => {
    const w = world();
    expect((await createHandler(w.deps)(post())).status).toBe(401);
    expect((await createHandler(w.deps)(post("guess"))).status).toBe(401);
    expect(w.rates).toEqual([]);
  });

  it("refreshes for the scheduled job", async () => {
    const w = world();
    const response = await createHandler(w.deps)(post("admin-secret"));
    expect(response.status).toBe(200);
    expect((await response.json()).saved).toBe(4);
  });
});
