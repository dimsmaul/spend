import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { Route, Routes } from "react-router-dom";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { useLocaleStore } from "@/stores/localeStore";
import { CompanyNav } from "@/features/tenant";
import { AccountsPage, FinanceOverviewPage, FiscalYearsPage } from "@/features/finance";
import {
  ACCOUNTS,
  READ_ONLY_PERMS,
  click,
  json,
  mockApi,
  pickOption,
  renderWithProviders,
  setupFinanceWorld,
  type,
} from "./harness";

beforeEach(() => {
  setupFinanceWorld();
  (globalThis as any).confirm = () => true;
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("finance switched off", () => {
  it("redirects every page home and hides the nav items", async () => {
    configureServices({ finance: "" });
    mockApi({});
    renderWithProviders(
      <Routes>
        <Route path="/" element={<div>home page</div>} />
        <Route path="/finance" element={<FinanceOverviewPage />} />
      </Routes>,
      "/finance",
    );
    expect(screen.getByText("home page")).toBeTruthy();
    cleanup();

    mockApi({});
    renderWithProviders(<CompanyNav />);
    await screen.findByRole("link", { name: "Company settings" });
    expect(screen.queryByRole("link", { name: "Accounts" })).toBeNull();
  });

  it("shows the finance items in the nav when it is on", async () => {
    mockApi({});
    renderWithProviders(<CompanyNav />);
    expect(await screen.findByRole("link", { name: "Accounts" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tax" })).toBeTruthy();
  });

  it("asks to choose a company when none is active", async () => {
    setupFinanceWorld();
    const { useActiveTenantStore } = await import("@/features/tenant");
    useActiveTenantStore.setState({ activeId: null });
    mockApi({});
    renderWithProviders(<AccountsPage />);
    expect(await screen.findByTestId("finance-none")).toBeTruthy();
  });
});

describe("overview", () => {
  it("offers setup on an empty chart and calls /setup", async () => {
    let seeded = false;
    const calls = mockApi({
      "GET /accounts": () => ({ items: seeded ? ACCOUNTS : [], total: seeded ? 3 : 0 }),
      "POST /setup": () => {
        seeded = true;
        return { tenant_id: "t1" };
      },
      "GET /fiscal-years": () => ({ items: [], total: 0 }),
      "GET /reports/profit-loss": () => ({
        from: "", to: "", revenue: { items: [], total: 5000 }, expense: { items: [], total: 2000 }, net: 3000,
      }),
    });
    renderWithProviders(<FinanceOverviewPage />);
    click(await screen.findByRole("button", { name: "Set up bookkeeping" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /setup")).toBe(true));
    expect(await screen.findByTestId("finance-links")).toBeTruthy();
    expect(await screen.findByTestId("profit-net")).toHaveProperty("textContent", expect.stringContaining("3,000"));
    expect(screen.getByTestId("fiscal-year-card").textContent).toContain("No fiscal year covers today");
  });

  it("without manage permission the setup card has no button", async () => {
    mockApi({ "GET /accounts": () => ({ items: [], total: 0 }) }, READ_ONLY_PERMS);
    renderWithProviders(<FinanceOverviewPage />);
    await screen.findByTestId("setup-card");
    expect(screen.queryByRole("button", { name: "Set up bookkeeping" })).toBeNull();
  });
});

describe("accounts", () => {
  const list = { "GET /accounts": () => ({ items: ACCOUNTS, total: 3 }), "GET /settings": () => ({ ar_account_id: "a1" }) };

  it("groups accounts by type and creates one", async () => {
    const calls = mockApi({ ...list, "POST /accounts": (b) => json({ id: "a9", ...b }, 201) });
    renderWithProviders(<AccountsPage />);
    expect(await screen.findByTestId("accounts-ASSET")).toBeTruthy();
    expect(screen.getByTestId("accounts-REVENUE")).toBeTruthy();
    expect(screen.getByTestId("account-6-1000").textContent).toContain("Inactive");

    click(screen.getByRole("button", { name: "New account" }));
    type(await screen.findByLabelText("Code"), "1-1200");
    type(screen.getByLabelText("Name"), "Bank");
    click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /accounts")).toBe(true));
    expect(calls.find((c) => c.key === "POST /accounts")!.body).toEqual({
      code: "1-1200", name: "Bank", type: "ASSET", parent_id: null, is_active: true,
    });
  });

  it("edits the account mapping", async () => {
    const calls = mockApi({ ...list, "PATCH /settings": () => ({}) });
    renderWithProviders(<AccountsPage />);
    const card = await screen.findByTestId("account-mapping");
    await waitFor(() => expect(card.querySelector("form")).toBeTruthy());
    click(screen.getByRole("combobox", { name: "Accounts payable" }));
    pickOption(await screen.findByRole("option", { name: "4-1000 Pendapatan Usaha" }));
    click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /settings")).toBe(true));
    const body = calls.find((c) => c.key === "PATCH /settings")!.body;
    expect(body.ap_account_id).toBe("a2");
    expect(body.ar_account_id).toBe("a1");
  });

  it("offers to deactivate an account that is in use", async () => {
    const calls = mockApi({
      ...list,
      "DELETE /accounts/a1": () => json({ error: "account_in_use" }, 409),
      "PATCH /accounts/a1": () => ({}),
    });
    renderWithProviders(<AccountsPage />);
    click(await screen.findByRole("button", { name: "Delete 1-1100" }));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /accounts/a1")).toBe(true));
    expect(calls.find((c) => c.key === "PATCH /accounts/a1")!.body).toEqual({ is_active: false });
  });

  it("hides manage actions without the manage permission", async () => {
    mockApi(list, READ_ONLY_PERMS);
    renderWithProviders(<AccountsPage />);
    await screen.findByTestId("accounts-ASSET");
    expect(screen.queryByRole("button", { name: "New account" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit 1-1100" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete 1-1100" })).toBeNull();
    await screen.findByTestId("account-mapping");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});

describe("fiscal years", () => {
  const FY = { id: "f1", name: "FY 2026", start_date: "2026-01-01", end_date: "2026-12-31", status: "OPEN" };

  it("creates a year with a custom date range", async () => {
    const calls = mockApi({
      "GET /fiscal-years": () => ({ items: [FY], total: 1 }),
      "POST /fiscal-years": (b) => json({ id: "f2", status: "OPEN", ...b }, 201),
    });
    renderWithProviders(<FiscalYearsPage />);
    click(await screen.findByRole("button", { name: "New fiscal year" }));
    type(await screen.findByLabelText("Name"), "Broken year");
    type(screen.getByLabelText("Start date"), "2027-04-01");
    type(screen.getByLabelText("End date"), "2028-03-31");
    click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /fiscal-years")).toBe(true));
    expect(calls.find((c) => c.key === "POST /fiscal-years")!.body).toEqual({
      name: "Broken year", start_date: "2027-04-01", end_date: "2028-03-31",
    });
  });

  it("closes and reopens, and hides that without the permission", async () => {
    let status = "OPEN";
    const calls = mockApi({
      "GET /fiscal-years": () => ({ items: [{ ...FY, status }], total: 1 }),
      "PATCH /fiscal-years/f1": (b) => {
        status = b.status;
        return {};
      },
    });
    renderWithProviders(<FiscalYearsPage />);
    click(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(calls.find((c) => c.key === "PATCH /fiscal-years/f1")?.body).toEqual({ status: "CLOSED" }));
    click(await screen.findByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(calls.filter((c) => c.key === "PATCH /fiscal-years/f1").length).toBe(2));
    expect(calls.filter((c) => c.key === "PATCH /fiscal-years/f1")[1].body).toEqual({ status: "OPEN" });

    cleanup();
    mockApi({ "GET /fiscal-years": () => ({ items: [FY], total: 1 }) }, READ_ONLY_PERMS);
    renderWithProviders(<FiscalYearsPage />);
    await screen.findByTestId("fy-f1");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.queryByRole("button", { name: "New fiscal year" })).toBeNull();
  });
});

describe("error codes", () => {
  const failing = {
    "GET /fiscal-years": () => ({ items: [], total: 0 }),
    "POST /fiscal-years": () => json({ error: "fiscal_year_overlap" }, 409),
  };
  const submit = async () => {
    click(await screen.findByRole("button", { name: "New fiscal year" }));
    await screen.findByLabelText("Start date");
    click(screen.getByRole("button", { name: "Create" }));
  };

  it("translates a known code, in either language", async () => {
    mockApi(failing);
    renderWithProviders(<FiscalYearsPage />);
    await submit();
    expect(await screen.findByText("This fiscal year overlaps another one.")).toBeTruthy();
    cleanup();

    useLocaleStore.setState({ locale: "id" });
    mockApi(failing);
    renderWithProviders(<FiscalYearsPage />);
    click(await screen.findByRole("button", { name: "Tahun fiskal baru" }));
    await screen.findByLabelText("Tanggal mulai");
    click(screen.getByRole("button", { name: "Buat" }));
    expect(await screen.findByText("Tahun fiskal ini tumpang tindih dengan yang lain.")).toBeTruthy();
  });

  it("falls back to a generic message for an unknown code", async () => {
    mockApi({ ...failing, "POST /fiscal-years": () => json({ error: "weird_thing" }, 409) });
    renderWithProviders(<FiscalYearsPage />);
    await submit();
    expect(await screen.findByText("Something went wrong (weird_thing).")).toBeTruthy();
  });
});
