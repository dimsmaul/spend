import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import * as svc from "@/lib/services";

afterEach(() => svc.configureServices({ tenant: "", finance: "" }));

describe("service flags", () => {
  it("are off with no URLs", () => {
    svc.configureServices({ tenant: "", finance: "" });
    expect(svc.tenantEnabled).toBe(false);
    expect(svc.financeEnabled).toBe(false);
  });

  it("tenant alone enables tenant only; finance needs the tenant URL too", () => {
    svc.configureServices({ tenant: "https://t.test/", finance: "" });
    expect(svc.tenantUrl).toBe("https://t.test");
    expect(svc.tenantEnabled).toBe(true);
    expect(svc.financeEnabled).toBe(false);

    svc.configureServices({ finance: "https://f.test" });
    expect(svc.financeEnabled).toBe(true);

    svc.configureServices({ tenant: "" });
    expect(svc.financeEnabled).toBe(false);
  });
});

describe("serviceFetch", () => {
  const withSession = () =>
    spyOn(supabase.auth, "getSession").mockResolvedValue({
      data: { session: { access_token: "tok-123" } },
      error: null,
    } as any);

  it("builds the URL, sends the bearer token and a JSON body", async () => {
    withSession();
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ id: "x" }), { headers: { "content-type": "application/json" } }),
    );
    const out = await svc.serviceFetch("https://t.test", "tenant", "/tenants", {
      method: "POST",
      body: { name: "Acme" },
    });
    expect(out).toEqual({ id: "x" });
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://t.test/functions/v1/tenant/tenants");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer tok-123");
    expect(headers.get("content-type")).toBe("application/json");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"name":"Acme"}');
  });

  it("throws Error(code) from the error body", async () => {
    withSession();
    spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "role_in_use" }), {
        status: 409,
        headers: { "content-type": "application/json" },
      }),
    );
    await expect(svc.serviceFetch("https://t.test", "tenant", "/x")).rejects.toThrow("role_in_use");
  });

  it("falls back to http_<status> when the body has no code", async () => {
    withSession();
    spyOn(globalThis, "fetch").mockResolvedValue(new Response("boom", { status: 502 }));
    await expect(svc.serviceFetch("https://t.test", "tenant", "/x")).rejects.toThrow("http_502");
  });

  it("returns text for text/csv", async () => {
    withSession();
    spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("a,b\n1,2\n", { headers: { "content-type": "text/csv; charset=utf-8" } }),
    );
    expect(await svc.serviceFetch("https://f.test", "finance", "/tax/export/efaktur.csv")).toBe("a,b\n1,2\n");
  });
});
