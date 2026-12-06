import React from "react";
import { spyOn } from "bun:test";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { SidebarProvider } from "@/components/ui/sidebar";
import { configureServices } from "@/lib/services";
import { useAuthStore } from "@/stores/authStore";
import { useLocaleStore } from "@/stores/localeStore";
import { useActiveTenantStore } from "../store";
import type { Me, MyTenant, PermissionDef, Role } from "../types";

export const TENANT_URL = "https://tenant.test";

export const ALL_PERMS = [
  "tenant.settings.manage",
  "tenant.members.read",
  "tenant.members.manage",
  "tenant.roles.manage",
  "finance.accounts.read",
  "finance.reports.read",
];

export const CATALOGUE: PermissionDef[] = ALL_PERMS.map((key) => ({
  key,
  group: key.startsWith("tenant") ? "tenant" : "finance",
}));

export const OWNER = { id: "r-owner", name: "Owner", is_system: true };
export const VIEWER = { id: "r-viewer", name: "Viewer", is_system: false };
export const ACCOUNTANT = { id: "r-acc", name: "Accountant", is_system: false };

export const tenantOf = (id: string, name: string, role = OWNER, permissions = ALL_PERMS): MyTenant => ({
  id,
  name,
  role,
  permissions,
});

export const ROLES: Role[] = [
  { ...OWNER, permissions: ALL_PERMS, member_count: 1 },
  { ...ACCOUNTANT, permissions: ["finance.accounts.read"], member_count: 1 },
  { ...VIEWER, permissions: ["finance.reports.read"], member_count: 0 },
];

export function meOf(tenants: MyTenant[], invitations: Me["invitations"] = []): Me {
  return { user: { id: "u1", email: "me@spend.test" }, tenants, invitations };
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

type Handler = (body: any) => unknown;

/** Fakes the tenant service: handlers are keyed "METHOD /path". Every call is recorded. */
export function mockTenantApi(handlers: Record<string, Handler>) {
  const calls: { key: string; body: any; headers: Headers }[] = [];
  spyOn(globalThis, "fetch").mockImplementation((async (url: any, init: any = {}) => {
    const path = String(url).replace(`${TENANT_URL}/functions/v1/tenant`, "");
    const key = `${init.method ?? "GET"} ${path}`;
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ key, body, headers: new Headers(init.headers) });
    const handler = handlers[key];
    if (!handler) return json({ error: "not_found" }, 404);
    const out = handler(body);
    return out instanceof Response ? out : json(out);
  }) as any);
  return calls;
}

/** Tenant service on, signed in as u1, English, nothing chosen yet. */
export function setupTenantWorld(activeId: string | null = null) {
  configureServices({ tenant: TENANT_URL, finance: "" });
  useLocaleStore.setState({ locale: "en" });
  useAuthStore.setState({ user: { id: "u1", email: "me@spend.test" } as User });
  useActiveTenantStore.setState({ activeId });
  window.localStorage.removeItem("spend_active_tenant");
}

export function renderWithProviders(ui: React.ReactElement, path = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SidebarProvider>{ui}</SidebarProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The checkbox is a span; happy-dom only toggles through its hidden input. */
export const toggleBox = (testId: string) =>
  act(() => void fireEvent.click(screen.getByTestId(testId).parentElement!.querySelector("input")!));

/** A base-ui select option needs a hover and a full pointer press, not a bare click. */
export const pickOption = (option: Element) =>
  act(() => {
    fireEvent.pointerMove(option);
    fireEvent.mouseMove(option);
    fireEvent.pointerDown(option);
    fireEvent.mouseDown(option);
    fireEvent.pointerUp(option);
    fireEvent.mouseUp(option);
    fireEvent.click(option);
  });
