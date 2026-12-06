import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { CompanyNav, TenantSwitcher, useActiveTenantStore } from "@/features/tenant";
import { renderWithProviders, mockTenantApi, meOf, tenantOf, setupTenantWorld } from "./harness";

const ACME = tenantOf("t1", "Acme");
const BETA = tenantOf("t2", "Beta");

const Shell = () => (
  <>
    <TenantSwitcher />
    <CompanyNav />
  </>
);

beforeEach(() => setupTenantWorld());
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("tenant switcher", () => {
  it("renders nothing and makes no request when the tenant service is off", () => {
    configureServices({ tenant: "" });
    const calls = mockTenantApi({});
    renderWithProviders(<Shell />);
    expect(screen.queryByTestId("tenant-switcher")).toBeNull();
    expect(screen.queryByTestId("company-nav")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("lists Personal, each company and Create company", async () => {
    mockTenantApi({ "GET /me": () => meOf([ACME, BETA]) });
    renderWithProviders(<Shell />);
    await waitFor(() => expect(screen.getByTestId("tenant-switcher")).toBeTruthy());
    expect(screen.getByTestId("tenant-switcher").textContent).toContain("Personal");

    act(() => void fireEvent.click(screen.getByTestId("tenant-switcher")));
    expect(screen.getByTestId("tenant-option-personal")).toBeTruthy();
    expect((await screen.findByTestId("tenant-option-t1")).textContent).toContain("Acme");
    expect(screen.getByTestId("tenant-option-t2").textContent).toContain("Beta");
    expect(screen.getByTestId("tenant-create").textContent).toContain("Create company");
  });

  it("switching company stores the choice and shows the Company nav", async () => {
    mockTenantApi({ "GET /me": () => meOf([ACME, BETA]) });
    renderWithProviders(<Shell />);
    await waitFor(() => expect(screen.getByTestId("tenant-switcher")).toBeTruthy());
    expect(screen.queryByTestId("company-nav")).toBeNull(); // Personal: no company group

    act(() => void fireEvent.click(screen.getByTestId("tenant-switcher")));
    const option = await screen.findByTestId("tenant-option-t2");
    act(() => void fireEvent.click(option));

    expect(useActiveTenantStore.getState().activeId).toBe("t2");
    expect(window.localStorage.getItem("spend_active_tenant")).toBe("t2");
    await waitFor(() => expect(screen.getByTestId("tenant-switcher").textContent).toContain("Beta"));
    expect(screen.getByTestId("company-nav").textContent).toContain("Company settings");
  });

  it("drops a stored company the user no longer belongs to", async () => {
    setupTenantWorld("gone");
    mockTenantApi({ "GET /me": () => meOf([ACME]) });
    renderWithProviders(<Shell />);
    await waitFor(() => expect(useActiveTenantStore.getState().activeId).toBeNull());
    expect(window.localStorage.getItem("spend_active_tenant")).toBeNull();
  });

  it("accepting an invitation calls the endpoint and activates that company", async () => {
    let accepted = false;
    const calls = mockTenantApi({
      "GET /me": () =>
        meOf(accepted ? [ACME] : [], accepted ? [] : [
          { id: "inv1", tenant_id: "t1", tenant_name: "Acme", role_name: "Viewer", created_at: "2026-01-01" },
        ]),
      "POST /invitations/inv1/accept": () => {
        accepted = true;
        return { tenant_id: "t1" };
      },
    });
    renderWithProviders(<Shell />);
    const card = await screen.findByTestId("invitation-inv1");
    expect(card.textContent).toContain("Acme invited you as Viewer");
    act(() => void fireEvent.click(screen.getByText("Accept")));

    await waitFor(() => expect(useActiveTenantStore.getState().activeId).toBe("t1"));
    expect(calls.some((c) => c.key === "POST /invitations/inv1/accept")).toBe(true);
    await waitFor(() => expect(screen.queryByTestId("pending-invitations")).toBeNull());
  });

  it("declining an invitation calls decline", async () => {
    const calls = mockTenantApi({
      "GET /me": () =>
        meOf([], [{ id: "inv2", tenant_id: "t9", tenant_name: "Zed", role_name: "Admin", created_at: "2026-01-01" }]),
      "POST /invitations/inv2/decline": () => ({ ok: true }),
    });
    renderWithProviders(<Shell />);
    await screen.findByTestId("invitation-inv2");
    act(() => void fireEvent.click(screen.getByText("Decline")));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invitations/inv2/decline")).toBe(true));
  });

  it("creates a company from the dialog and makes it active", async () => {
    let created = false;
    const calls = mockTenantApi({
      "GET /me": () => meOf(created ? [tenantOf("t-new", "Acme")] : []),
      "POST /tenants": (b) => {
        created = true;
        return { id: "t-new", ...b };
      },
    });
    renderWithProviders(<Shell />);
    await waitFor(() => expect(screen.getByTestId("tenant-switcher")).toBeTruthy());
    act(() => void fireEvent.click(screen.getByTestId("tenant-switcher")));
    act(() => void fireEvent.click(screen.getByTestId("tenant-create")));

    // empty name is refused locally
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Create" })));
    expect(screen.getByText("Company name is required")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Company name"), { target: { value: "  Acme  " } });
    fireEvent.change(screen.getByLabelText("NPWP"), { target: { value: "0123" } });
    act(() => void fireEvent.click(screen.getByRole("button", { name: "Create" })));

    await waitFor(() => expect(useActiveTenantStore.getState().activeId).toBe("t-new"));
    const post = calls.find((c) => c.key === "POST /tenants")!;
    expect(post.body).toMatchObject({ name: "Acme", npwp: "0123", legal_name: null, is_pkp: false });
  });
});
