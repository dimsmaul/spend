import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { ContactsPage } from "@/features/finance";
import {
  FINANCE_PERMS,
  click,
  json,
  mockApi,
  pickOption,
  renderWithProviders,
  setupFinanceWorld,
  type,
} from "./harness";

const PERMS = [...FINANCE_PERMS, "finance.contacts.read", "finance.contacts.manage"];
const CONTACTS = [
  { id: "c1", kind: "CUSTOMER", name: "PT Maju", npwp: "01.234", nik: null, address: null, email: null, is_active: true },
  { id: "c2", kind: "VENDOR", name: "CV Sumber", npwp: null, nik: null, address: null, email: "a@b.co", is_active: false },
];
const list = { "GET /contacts": () => ({ items: CONTACTS, total: 45 }) };

beforeEach(() => {
  setupFinanceWorld();
  (globalThis as any).confirm = () => true;
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("contacts list", () => {
  it("filters by kind, search, active and page through the service", async () => {
    const calls = mockApi(list, PERMS);
    renderWithProviders(<ContactsPage />);
    await screen.findByTestId("contact-c1");
    click(screen.getByRole("combobox", { name: "Type" }));
    pickOption(await screen.findByRole("option", { name: "Vendor" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("kind") === "VENDOR")).toBe(true));
    click(screen.getByRole("combobox", { name: "Status" }));
    pickOption(await screen.findByRole("option", { name: "Inactive" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("active") === "false")).toBe(true));
    type(screen.getByLabelText("Search"), "sum");
    await waitFor(() => expect(calls.some((c) => c.query.get("q") === "sum")).toBe(true));
    click(await screen.findByText("2", { selector: "[data-slot=pagination-link]" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("page") === "2")).toBe(true));
    expect(calls.every((c) => c.key !== "GET /contacts" || c.query.get("page_size") === "20")).toBe(true);
  });

  it("creates a contact with empty optional fields as null", async () => {
    const calls = mockApi({ ...list, "POST /contacts": (b) => json({ id: "c9", ...b }, 201) }, PERMS);
    renderWithProviders(<ContactsPage />);
    click(await screen.findByRole("button", { name: "New contact" }));
    const dialog = await screen.findByRole("dialog");
    type(within(dialog).getByLabelText("Name"), " PT Baru ");
    type(within(dialog).getByLabelText("NPWP"), "99.999");
    // a short NPWP gets the digit-count hint
    expect(within(dialog).getByTestId("contact-tax-hint")).toBeTruthy();
    type(within(dialog).getByLabelText("NPWP"), "01.234.567.8-901.000");
    expect(within(dialog).queryByTestId("contact-tax-hint")).toBeNull();
    click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /contacts")).toBe(true));
    // dots and dashes are stripped before sending
    expect(calls.find((c) => c.key === "POST /contacts")!.body).toEqual({
      kind: "CUSTOMER", name: "PT Baru", npwp: "012345678901000", nik: null, address: null, email: null, is_active: true,
    });
  });

  it("offers to deactivate a contact that is in use", async () => {
    const calls = mockApi(
      { ...list, "DELETE /contacts/c1": () => json({ error: "contact_in_use" }, 409), "PATCH /contacts/c1": () => ({}) },
      PERMS,
    );
    renderWithProviders(<ContactsPage />);
    click(await screen.findByRole("button", { name: "Delete PT Maju" }));
    await waitFor(() => expect(calls.some((c) => c.key === "PATCH /contacts/c1")).toBe(true));
    expect(calls.find((c) => c.key === "PATCH /contacts/c1")!.body).toEqual({ is_active: false });
  });

  it("hides manage actions without the manage permission", async () => {
    mockApi(list, [...FINANCE_PERMS, "finance.contacts.read"]);
    renderWithProviders(<ContactsPage />);
    await screen.findByTestId("contact-c1");
    expect(screen.queryByRole("button", { name: "New contact" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete PT Maju" })).toBeNull();
  });
});
