import { spyOn } from "bun:test";
import { act, fireEvent, screen } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import {
  TENANT_URL,
  json,
  meOf,
  setupTenantWorld,
  tenantOf,
} from "@/features/tenant/test/harness";

export { json, pickOption, renderWithProviders } from "@/features/tenant/test/harness";

export const FINANCE_URL = "https://finance.test";

export const FINANCE_PERMS = [
  "finance.accounts.read",
  "finance.accounts.manage",
  "finance.periods.manage",
  "finance.journals.read",
  "finance.journals.manage",
  "finance.tax.read",
  "finance.reports.read",
];
export const READ_ONLY_PERMS = FINANCE_PERMS.filter((p) => p.endsWith(".read"));

export const ACCOUNTS = [
  { id: "a1", code: "1-1100", name: "Kas", type: "ASSET", parent_id: null, is_active: true },
  { id: "a2", code: "4-1000", name: "Pendapatan Usaha", type: "REVENUE", parent_id: null, is_active: true },
  { id: "a3", code: "6-1000", name: "Beban Operasional", type: "EXPENSE", parent_id: null, is_active: false },
];

type Handler = (body: any, query: URLSearchParams) => unknown;

/**
 * Fakes both services. Tenant routes are keyed "GET /me"; finance routes by the path after
 * /tenants/t1, without the query: "GET /accounts". Every finance call is recorded.
 */
export function mockApi(handlers: Record<string, Handler>, perms = FINANCE_PERMS) {
  const calls: { key: string; body: any; query: URLSearchParams }[] = [];
  spyOn(globalThis, "fetch").mockImplementation((async (url: any, init: any = {}) => {
    const full = String(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (full.startsWith(TENANT_URL)) {
      const path = full.replace(`${TENANT_URL}/functions/v1/tenant`, "");
      return path === "/me" ? json(meOf([tenantOf("t1", "Acme", undefined, perms)])) : json({ error: "not_found" }, 404);
    }
    const [path, search = ""] = full.replace(`${FINANCE_URL}/functions/v1/finance/tenants/t1`, "").split("?");
    const query = new URLSearchParams(search);
    const key = `${method} ${path}`;
    calls.push({ key, body, query });
    const handler = handlers[key];
    if (!handler) return json({ error: "not_found" }, 404);
    const out = handler(body, query);
    return out instanceof Response ? out : json(out);
  }) as any);
  return calls;
}

/** Both services on, signed in, company t1 active, English. */
export function setupFinanceWorld() {
  setupTenantWorld("t1");
  configureServices({ tenant: TENANT_URL, finance: FINANCE_URL });
}

export const click = (el: Element) => act(() => void fireEvent.click(el));
export const type = (el: Element, value: string) => act(() => void fireEvent.change(el, { target: { value } }));

export const openTab = async (name: string) => {
  const tab = await screen.findByRole("tab", { name });
  act(() => {
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
  });
};
