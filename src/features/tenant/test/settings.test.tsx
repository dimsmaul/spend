import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { Route, Routes } from "react-router-dom";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { TenantSettingsPage } from "@/features/tenant";
import {
  ACCOUNTANT,
  ALL_PERMS,
  CATALOGUE,
  OWNER,
  ROLES,
  VIEWER,
  mockTenantApi,
  meOf,
  pickOption,
  renderWithProviders,
  setupTenantWorld,
  tenantOf,
  toggleBox,
} from "./harness";

const PROFILE = { id: "t1", name: "Acme", legal_name: "PT Acme", npwp: "01", address: "Jl. A", is_pkp: true };
const MEMBERS = {
  items: [
    { user_id: "u1", email: "me@spend.test", role: OWNER, created_at: "2026-01-01T00:00:00Z" },
    { user_id: "u2", email: "acc@spend.test", role: ACCOUNTANT, created_at: "2026-02-01T00:00:00Z" },
  ],
  total: 2,
};
const click = (el: Element) => act(() => void fireEvent.click(el));

/** Everything the page may fetch; tests override single routes. */
function api(extra: Record<string, (b: any) => unknown> = {}, me = meOf([tenantOf("t1", "Acme")])) {
  return mockTenantApi({
    "GET /me": () => me,
    "GET /permissions": () => ({ items: CATALOGUE }),
    "GET /tenants/t1": () => PROFILE,
    "GET /tenants/t1/members": () => MEMBERS,
    "GET /tenants/t1/roles": () => ({ items: ROLES }),
    "GET /tenants/t1/invitations": () => ({
      items: [{ id: "i1", email: "new@spend.test", role_id: VIEWER.id, status: "PENDING", created_at: "2026-03-01" }],
    }),
    ...extra,
  });
}

const openTab = async (name: string) => {
  const tab = await screen.findByRole("tab", { name });
  act(() => {
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
  });
};

beforeEach(() => {
  setupTenantWorld("t1");
  (globalThis as any).confirm = () => true;
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("settings route", () => {
  it("redirects home when the tenant service is off", () => {
    configureServices({ tenant: "" });
    renderWithProviders(
      <Routes>
        <Route path="/" element={<div>home page</div>} />
        <Route path="/tenant/settings" element={<TenantSettingsPage />} />
      </Routes>,
      "/tenant/settings",
    );
    expect(screen.getByText("home page")).toBeTruthy();
  });

  it("asks to pick a company when Personal is active", async () => {
    setupTenantWorld(null);
    api();
    renderWithProviders(<TenantSettingsPage />);
    expect(await screen.findByTestId("tenant-none")).toBeTruthy();
  });
});

describe("General tab", () => {
  it("owner edits the profile and PATCHes the tenant", async () => {
    const calls = api({ "PATCH /tenants/t1": (b) => ({ ...PROFILE, ...b }) });
    renderWithProviders(<TenantSettingsPage />);
    const name = (await screen.findByLabelText("Company name")) as HTMLInputElement;
    await waitFor(() => expect(name.value).toBe("Acme"));
    fireEvent.change(name, { target: { value: "Acme Indonesia" } });
    click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /tenants/t1")).toBe(true));
    expect(calls.find((c) => c.key === "PATCH /tenants/t1")!.body).toMatchObject({
      name: "Acme Indonesia",
      legal_name: "PT Acme",
      is_pkp: true,
    });
  });

  it("is read-only without tenant.settings.manage", async () => {
    api({}, meOf([tenantOf("t1", "Acme", VIEWER, ["finance.reports.read"])]));
    renderWithProviders(<TenantSettingsPage />);
    const name = (await screen.findByLabelText("Company name")) as HTMLInputElement;
    await waitFor(() => expect(name.value).toBe("Acme"));
    expect(name.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    // and no Members / Roles tabs for someone who cannot read members
    expect(screen.queryByRole("tab", { name: "Members" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Roles & Access" })).toBeNull();
  });
});

describe("Members tab", () => {
  it("lists members and pending invitations, and invites by email and role", async () => {
    const calls = api({
      "POST /tenants/t1/invitations": (b) => ({ id: "i2", ...b, created_at: "2026-03-02" }),
    });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    expect(await screen.findByTestId("member-u2")).toBeTruthy();
    expect(screen.getByTestId("member-u1").textContent).toContain("(you)");
    expect((await screen.findByTestId("pending-i1")).textContent).toContain("new@spend.test");

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "  Bob@Spend.test " } });
    click(screen.getByRole("button", { name: "Invite" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /tenants/t1/invitations")).toBe(true));
    // defaults to the first non-Owner role
    expect(calls.find((c) => c.key === "POST /tenants/t1/invitations")!.body).toEqual({
      email: "bob@spend.test",
      role_id: ACCOUNTANT.id,
    });
  });

  it("revokes a pending invitation", async () => {
    const calls = api({ "DELETE /tenants/t1/invitations/i1": () => ({ ok: true }) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    const row = await screen.findByTestId("pending-i1");
    click(within(row).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(calls.some((c) => c.key === "DELETE /tenants/t1/invitations/i1")).toBe(true));
  });

  it("removes a member after confirming", async () => {
    const calls = api({ "DELETE /tenants/t1/members/u2": () => ({ ok: true }) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    click(await screen.findByTestId("remove-member-u2"));
    await waitFor(() => expect(calls.some((c) => c.key === "DELETE /tenants/t1/members/u2")).toBe(true));
  });

  it("changes a member's role", async () => {
    const calls = api({ "PATCH /tenants/t1/members/u2": () => ({}) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    const row = await screen.findByTestId("member-u2");
    click(within(row).getByRole("combobox"));
    pickOption(await screen.findByRole("option", { name: "Viewer" }));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /tenants/t1/members/u2")).toBe(true));
    expect(calls.find((c) => c.key === "PATCH /tenants/t1/members/u2")!.body).toEqual({ role_id: VIEWER.id });
  });

  it("refetches /me after changing a role so permissions refresh", async () => {
    const calls = api({ "PATCH /tenants/t1/members/u2": () => ({}) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    const row = await screen.findByTestId("member-u2");
    const before = calls.filter((c) => c.key === "GET /me").length;
    click(within(row).getByRole("combobox"));
    pickOption(await screen.findByRole("option", { name: "Viewer" }));
    await waitFor(() => expect(calls.filter((c) => c.key === "GET /me").length).toBeGreaterThan(before));
  });

  it("shows no Members tab for a roles-manage-only user", async () => {
    api({}, meOf([tenantOf("t1", "Acme", ACCOUNTANT, ["tenant.roles.manage"])]));
    renderWithProviders(<TenantSettingsPage />);
    await screen.findByRole("tab", { name: "Roles & Access" });
    expect(screen.queryByRole("tab", { name: "Members" })).toBeNull();
  });

  it("an Admin cannot touch the Owner, but can leave", async () => {
    const admin = { id: "r-admin", name: "Admin", is_system: false };
    api({}, meOf([tenantOf("t1", "Acme", admin, ALL_PERMS)]));
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    // the signed-in user (u1) is listed as Owner in MEMBERS: no role select, but the Leave button stays
    const own = await screen.findByTestId("member-u1");
    expect(within(own).queryByRole("combobox")).toBeNull();
    expect(within(own).getByTestId("remove-member-u1").textContent).toContain("Leave");
    // another member stays editable
    expect(within(screen.getByTestId("member-u2")).getByRole("combobox")).toBeTruthy();
  });

  it("hides every management action without tenant.members.manage", async () => {
    api({}, meOf([tenantOf("t1", "Acme", ACCOUNTANT, ["tenant.members.read", "finance.accounts.read"])]));
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    await screen.findByTestId("member-u2");
    expect(screen.queryByLabelText("Email address")).toBeNull();
    expect(screen.queryByTestId("remove-member-u2")).toBeNull();
    expect(within(screen.getByTestId("member-u2")).queryByRole("combobox")).toBeNull();
    expect(screen.queryByTestId("pending-i1")).toBeNull();
  });

  it("shows a translated error for a service error code", async () => {
    api({
      "POST /tenants/t1/invitations": () => new Response(JSON.stringify({ error: "already_member" }), {
        status: 409,
        headers: { "content-type": "application/json" },
      }),
    });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Members");
    await screen.findByTestId("member-u2");
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "acc@spend.test" } });
    click(screen.getByRole("button", { name: "Invite" }));
    expect(await screen.findByText("This person is already a member.")).toBeTruthy();
  });
});

describe("Roles & Access tab", () => {
  it("lists roles with member counts", async () => {
    api();
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    expect((await screen.findByTestId("role-r-acc")).textContent).toContain("1 members");
    expect(screen.getByTestId("role-r-viewer").textContent).toContain("0 members");
  });

  it("shows the Owner role locked: every box checked and disabled, no save", async () => {
    api();
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    await screen.findByTestId("role-editor");
    const box = await screen.findByTestId("perm-finance.accounts.read");
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(box.hasAttribute("disabled") || box.getAttribute("aria-disabled") === "true").toBe(true);
    expect(screen.queryByTestId("save-role")).toBeNull();
  });

  it("toggling permissions and saving PATCHes the role", async () => {
    const calls = api({ "PATCH /tenants/t1/roles/r-acc": (b) => ({ ...ROLES[1], ...b }) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    click(await screen.findByTestId("role-r-acc"));
    const reports = await screen.findByTestId("perm-finance.reports.read");
    const accounts = screen.getByTestId("perm-finance.accounts.read");
    expect(accounts.getAttribute("aria-checked")).toBe("true");
    expect(reports.getAttribute("aria-checked")).toBe("false");
    expect((screen.getByTestId("save-role") as HTMLButtonElement).disabled).toBe(true);

    toggleBox("perm-finance.reports.read");
    toggleBox("perm-finance.accounts.read");
    expect(screen.getByTestId("perm-finance.reports.read").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("perm-finance.accounts.read").getAttribute("aria-checked")).toBe("false");

    click(screen.getByTestId("save-role"));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /tenants/t1/roles/r-acc")).toBe(true));
    expect(calls.find((c) => c.key === "PATCH /tenants/t1/roles/r-acc")!.body).toEqual({
      name: "Accountant",
      permissions: ["finance.reports.read"],
    });
  });

  it("creates a role", async () => {
    const calls = api({ "POST /tenants/t1/roles": (b) => ({ id: "r-new", is_system: false, member_count: 0, ...b }) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    fireEvent.change(await screen.findByLabelText("New role name"), { target: { value: "Auditor" } });
    click(screen.getByRole("button", { name: "Create role" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /tenants/t1/roles")).toBe(true));
    expect(calls.find((c) => c.key === "POST /tenants/t1/roles")!.body).toEqual({ name: "Auditor", permissions: [] });
  });

  it("deletes an unused role but not one with members", async () => {
    const calls = api({ "DELETE /tenants/t1/roles/r-viewer": () => ({ ok: true }) });
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    click(await screen.findByTestId("role-r-acc"));
    await screen.findByTestId("save-role");
    expect((screen.getByTestId("delete-role") as HTMLButtonElement).disabled).toBe(true);

    click(screen.getByTestId("role-r-viewer"));
    await waitFor(() => expect((screen.getByTestId("delete-role") as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByTestId("delete-role"));
    await waitFor(() => expect(calls.some((c) => c.key === "DELETE /tenants/t1/roles/r-viewer")).toBe(true));
  });

  it("is read-only without tenant.roles.manage", async () => {
    api({}, meOf([tenantOf("t1", "Acme", ACCOUNTANT, ["tenant.members.read"])]));
    renderWithProviders(<TenantSettingsPage />);
    await openTab("Roles & Access");
    click(await screen.findByTestId("role-r-acc"));
    await screen.findByTestId("role-editor");
    expect(screen.queryByTestId("save-role")).toBeNull();
    expect(screen.queryByLabelText("New role name")).toBeNull();
  });
});
