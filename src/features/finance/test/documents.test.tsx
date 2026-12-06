import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { BillsPage, InvoicesPage } from "@/features/finance";
import {
  ACCOUNTS,
  FINANCE_PERMS,
  click,
  json,
  mockApi,
  pickOption,
  renderWithProviders,
  setupFinanceWorld,
  type,
} from "./harness";

const MANAGE = ["finance.invoices.read", "finance.invoices.manage", "finance.bills.read", "finance.bills.manage", "finance.contacts.read"];
const PERMS = [...FINANCE_PERMS, ...MANAGE, "finance.accounts.read", "finance.payments.manage"];
const digits = (el: HTMLElement) => el.textContent!.replace(/\D/g, "");

const CONTACTS = [
  { id: "c1", kind: "CUSTOMER", name: "PT Maju", is_active: true },
  { id: "c2", kind: "VENDOR", name: "CV Sumber", is_active: true },
  { id: "c3", kind: "BOTH", name: "Dua Arah", is_active: true },
];
const doc = (id: string, over: Record<string, unknown> = {}) => ({
  id, number: null, vendor_ref: null, contact_id: "c1", date: "2026-03-01", due_date: "2026-03-31", ppn_mode: "FULL",
  subtotal: 1_000_000, dpp: 1_000_000, ppn: 120_000, total: 1_120_000, wht_type: "PPH23", wht_rate: 0.02, wht_amount: 20_000,
  paid_amount: 0, wht_settled: 0, status: "DRAFT", memo: null, contact: { id: "c1", name: "PT Maju" }, ...over,
});
const LINES = [{ id: "l1", description: "Jasa", qty: 1, unit_price: 1_000_000, amount: 1_000_000, account_id: "a2" }];
const DRAFT = doc("d1");
const POSTED = doc("d2", { number: "INV-2026-0001", status: "POSTED" });
const PARTIAL = doc("d3", { number: "INV-2026-0002", status: "PARTIAL", paid_amount: 500_000, wht_settled: 20_000 });
const PAY1 = { id: "p1", date: "2026-03-10", amount: 500_000, wht_amount: 20_000, cash_account_id: "a1", status: "ACTIVE" };
const full = (d: ReturnType<typeof doc>) => ({ ...d, lines: LINES, payments: [] });

const api = (extra: Record<string, (b: any, q: URLSearchParams) => unknown> = {}, perms = PERMS) =>
  mockApi(
    {
      "GET /invoices": () => ({ items: [DRAFT, POSTED, PARTIAL], total: 45 }),
      "GET /invoices/d1": () => full(DRAFT),
      "GET /invoices/d2": () => full(POSTED),
      "GET /invoices/d3": () => ({ ...full(PARTIAL), payments: [PAY1] }),
      "GET /bills": () => ({ items: [doc("b1", { contact_id: "c2", vendor_ref: "SUP-1" })], total: 1 }),
      "GET /bills/b1": () => full(doc("b1", { contact_id: "c2", vendor_ref: "SUP-1" })),
      "GET /contacts": () => ({ items: CONTACTS, total: 3 }),
      "GET /accounts": () => ({ items: ACCOUNTS, total: 3 }),
      "GET /tax/presets": () => ({ items: [{ key: "PPH23_JASA", wht_type: "PPH23", label: "PPh 23 jasa", rate: 0.02, tax_object_code: "24-104-01" }] }),
      ...extra,
    },
    perms,
  );

beforeEach(() => {
  setupFinanceWorld();
  (globalThis as any).confirm = () => true;
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

const pick = async (scope: HTMLElement, label: string, option: string) => {
  click(within(scope).getByRole("combobox", { name: label }));
  pickOption(await screen.findByRole("option", { name: option }));
};

describe("document list", () => {
  it("shows status and outstanding, and filters through the service", async () => {
    const calls = api();
    renderWithProviders(<InvoicesPage />);
    const partial = await screen.findByTestId("doc-d3");
    // 1,120,000 - 500,000 - 20,000
    expect(digits(within(partial).getAllByRole("cell")[5])).toBe("600000");
    expect(within(partial).getByText("Partially paid")).toBeTruthy();

    click(screen.getByRole("combobox", { name: "Status" }));
    pickOption(await screen.findByRole("option", { name: "Paid" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("status") === "PAID")).toBe(true));
    click(screen.getByRole("combobox", { name: "Customer" }));
    pickOption(await screen.findByRole("option", { name: "PT Maju" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("contact_id") === "c1")).toBe(true));
    type(screen.getByLabelText("From"), "2026-01-01");
    await waitFor(() => expect(calls.some((c) => c.query.get("from") === "2026-01-01")).toBe(true));
    click(await screen.findByText("2", { selector: "[data-slot=pagination-link]" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("page") === "2")).toBe(true));
  });
});

describe("invoice form", () => {
  it("previews the totals and sends the right body", async () => {
    const calls = api({ "POST /invoices": (b) => json(full(doc("d9", b)), 201) });
    renderWithProviders(<InvoicesPage />);
    await waitFor(() => expect((screen.getByRole("button", { name: "New invoice" }) as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByRole("button", { name: "New invoice" }));
    const dialog = await screen.findByRole("dialog");
    // customers only: the contact lookup asks for CUSTOMER
    await waitFor(() => expect(calls.some((c) => c.key === "GET /contacts" && c.query.get("kind") === "CUSTOMER" && c.query.get("active") === "true")).toBe(true));
    expect(within(dialog).queryByLabelText("Vendor reference")).toBeNull();

    await pick(dialog, "Customer", "PT Maju");
    type(within(dialog).getByLabelText("Description 1"), "Jasa konsultasi");
    type(within(dialog).getByLabelText("Unit price 1"), "1000000");
    await pick(dialog, "Account 1", "4-1000 Pendapatan Usaha");
    await pick(dialog, "PPN", "DPP nilai lain (11/12, 12% rate)");
    await pick(dialog, "Withholding preset", "PPh 23 jasa (24-104-01)");

    expect(digits(within(dialog).getByTestId("preview-subtotal"))).toBe("1000000");
    expect(digits(within(dialog).getByTestId("preview-dpp"))).toBe("916666");
    expect(digits(within(dialog).getByTestId("preview-ppn"))).toBe("109999");
    expect(digits(within(dialog).getByTestId("preview-total"))).toBe("1109999");
    expect(digits(within(dialog).getByTestId("preview-wht"))).toBe("20000");

    click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices")).toBe(true));
    expect(calls.find((c) => c.key === "POST /invoices")!.body).toEqual({
      contact_id: "c1",
      date: expect.any(String),
      due_date: expect.any(String),
      ppn_mode: "DPP_NILAI_LAIN",
      wht_type: "PPH23",
      wht_rate: 0.02,
      wht_preset: "PPH23_JASA",
      memo: null,
      lines: [{ description: "Jasa konsultasi", qty: 1, unit_price: 1_000_000, account_id: "a2" }],
    });
  });

  it("sends wht_preset null after editing the rate by hand", async () => {
    const calls = api({ "POST /invoices": (b) => json(full(doc("d9", b)), 201) });
    renderWithProviders(<InvoicesPage />);
    await waitFor(() => expect((screen.getByRole("button", { name: "New invoice" }) as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByRole("button", { name: "New invoice" }));
    const dialog = await screen.findByRole("dialog");
    await pick(dialog, "Customer", "PT Maju");
    type(within(dialog).getByLabelText("Description 1"), "Jasa");
    type(within(dialog).getByLabelText("Unit price 1"), "1000");
    await pick(dialog, "Account 1", "4-1000 Pendapatan Usaha");
    await pick(dialog, "Withholding preset", "PPh 23 jasa (24-104-01)");
    type(within(dialog).getByLabelText("Withholding rate (%)"), "3");
    click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices")).toBe(true));
    expect(calls.find((c) => c.key === "POST /invoices")!.body).toMatchObject({ wht_rate: 0.03, wht_preset: null });
  });

  it("falls back to typing the withholding rate without tax access", async () => {
    api({}, PERMS.filter((p) => p !== "finance.tax.read"));
    renderWithProviders(<InvoicesPage />);
    await waitFor(() => expect((screen.getByRole("button", { name: "New invoice" }) as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByRole("button", { name: "New invoice" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("combobox", { name: "Withholding preset" })).toBeNull();
    await pick(dialog, "Withholding type", "PPh 4(2)");
    type(within(dialog).getByLabelText("Withholding rate (%)"), "1.75");
    type(within(dialog).getByLabelText("Unit price 1"), "12345");
    expect(digits(within(dialog).getByTestId("preview-wht"))).toBe("216");
  });
});

describe("bill form", () => {
  it("has a vendor reference and only asks for vendors", async () => {
    const calls = api({ "POST /bills": (b) => json(full(doc("b9", b)), 201) });
    renderWithProviders(<BillsPage />);
    await waitFor(() => expect((screen.getByRole("button", { name: "New bill" }) as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByRole("button", { name: "New bill" }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(calls.some((c) => c.key === "GET /contacts" && c.query.get("kind") === "VENDOR" && c.query.get("active") === "true")).toBe(true));
    expect(calls.some((c) => c.key === "GET /contacts" && c.query.get("kind") === "CUSTOMER")).toBe(false);

    await pick(dialog, "Vendor", "CV Sumber");
    type(within(dialog).getByLabelText("Vendor reference"), "SUP-77");
    type(within(dialog).getByLabelText("Description 1"), "Sewa");
    type(within(dialog).getByLabelText("Unit price 1"), "500");
    await pick(dialog, "Account 1", "4-1000 Pendapatan Usaha");
    click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /bills")).toBe(true));
    const body = calls.find((c) => c.key === "POST /bills")!.body;
    expect(body.vendor_ref).toBe("SUP-77");
    expect(body.contact_id).toBe("c2");
    expect(body.wht_type).toBe("NONE");
  });
});

describe("document actions", () => {
  const open = async (name: string) => {
    click(await screen.findByRole("button", { name }));
    return screen.findByRole("dialog");
  };

  it("posts a draft", async () => {
    const calls = api({ "POST /invoices/d1/post": () => full({ ...DRAFT, status: "POSTED" }) });
    renderWithProviders(<InvoicesPage />);
    const dialog = await open("Draft");
    await within(dialog).findByText("Jasa");
    click(within(dialog).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices/d1/post")).toBe(true));
  });

  it("deletes a draft", async () => {
    const calls = api({ "DELETE /invoices/d1": () => ({ ok: true }) });
    renderWithProviders(<InvoicesPage />);
    const dialog = await open("Draft");
    click(await within(dialog).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((c) => c.key === "DELETE /invoices/d1")).toBe(true));
  });

  it("asks for a date before voiding a posted invoice", async () => {
    const calls = api({ "POST /invoices/d2/void": () => full({ ...POSTED, status: "VOID" }) });
    renderWithProviders(<InvoicesPage />);
    const dialog = await open("INV-2026-0001");
    click(await within(dialog).findByRole("button", { name: "Void" }));
    type(within(dialog).getByLabelText("Void date"), "2026-04-02");
    click(within(dialog).getByRole("button", { name: "Void document" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices/d2/void")).toBe(true));
    expect(calls.find((c) => c.key === "POST /invoices/d2/void")!.body).toEqual({ date: "2026-04-02" });
  });

  it("voids an active payment with a date and shows voided ones struck through", async () => {
    const voided = { ...PAY1, id: "p0", status: "VOID", voided_at: "2026-03-11T00:00:00Z" };
    const calls = api({
      "GET /invoices/d3": () => ({ ...full(PARTIAL), payments: [voided, PAY1] }),
      "POST /invoices/d3/payments/p1/void": () => ({ ...full(PARTIAL), payments: [voided, { ...PAY1, status: "VOID" }] }),
    });
    renderWithProviders(<InvoicesPage />);
    const dialog = await open("INV-2026-0002");
    const old = await within(dialog).findByTestId("payment-p0");
    expect(old.className).toContain("line-through");
    expect(within(old).getByText("Void")).toBeTruthy();
    expect(within(old).queryByTestId("void-payment-p0")).toBeNull();
    // a partially paid document cannot be voided as a whole
    expect(within(dialog).queryByRole("button", { name: "Void document" })).toBeNull();

    click(within(dialog).getByTestId("void-payment-p1"));
    type(within(dialog).getByLabelText("Void date"), "2026-04-02");
    click(within(dialog).getByRole("button", { name: "Void payment" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices/d3/payments/p1/void")).toBe(true));
    expect(calls.find((c) => c.key === "POST /invoices/d3/payments/p1/void")!.body).toEqual({ date: "2026-04-02" });
    // refetched afterwards
    await waitFor(() => expect(calls.filter((c) => c.key === "GET /invoices/d3").length).toBeGreaterThan(1));
  });

  it("offers the document Void when only voided payments remain", async () => {
    api({ "GET /invoices/d2": () => ({ ...full(POSTED), payments: [{ ...PAY1, status: "VOID" }] }) });
    renderWithProviders(<InvoicesPage />);
    const dialog = await open("INV-2026-0001");
    expect(await within(dialog).findByRole("button", { name: "Void" })).toBeTruthy();
  });

  it("uses the bills endpoints for bills", async () => {
    const calls = api({ "POST /bills/b1/post": () => full(doc("b1")) });
    renderWithProviders(<BillsPage />);
    const dialog = await open("Draft");
    await within(dialog).findByText("SUP-1", { exact: false });
    click(within(dialog).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /bills/b1/post")).toBe(true));
  });
});

describe("payment", () => {
  const openPayment = async (name: string) => {
    click(await screen.findByRole("button", { name }));
    const dialog = await screen.findByRole("dialog");
    click(await within(dialog).findByRole("button", { name: "Record payment" }));
    return { dialog, form: await within(dialog).findByTestId("payment-form") };
  };

  it("defaults to the remaining withholding and the cash that is left, then records it", async () => {
    const calls = api({ "POST /invoices/d2/payments": () => json({ id: "p1" }, 201) });
    renderWithProviders(<InvoicesPage />);
    const { form } = await openPayment("INV-2026-0001");
    expect(digits(within(form).getByTestId("payment-outstanding"))).toBe("1120000");
    expect((within(form).getByLabelText("Withholding amount") as HTMLInputElement).value).toBe("20000");
    expect((within(form).getByLabelText("Cash amount") as HTMLInputElement).value).toBe("1100000");
    // inactive and non-asset accounts are not offered; Kas is preselected
    expect(within(form).getByRole("combobox", { name: "Cash/bank account" }).textContent).toContain("1-1100 Kas");

    click(within(form).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /invoices/d2/payments")).toBe(true));
    expect(calls.find((c) => c.key === "POST /invoices/d2/payments")!.body).toEqual({
      date: expect.any(String), amount: 1_100_000, wht_amount: 20_000, cash_account_id: "a1",
    });
  });

  it("starts from what is left after earlier payments and blocks more than the outstanding", async () => {
    api();
    renderWithProviders(<InvoicesPage />);
    const { form } = await openPayment("INV-2026-0002");
    // 1,120,000 - 500,000 - 20,000 = 600,000, all withholding already settled
    expect(digits(within(form).getByTestId("payment-outstanding"))).toBe("600000");
    expect((within(form).getByLabelText("Withholding amount") as HTMLInputElement).value).toBe("0");
    expect((within(form).getByLabelText("Cash amount") as HTMLInputElement).value).toBe("600000");
    const save = within(form).getByRole("button", { name: "Record payment" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    type(within(form).getByLabelText("Cash amount"), "600001");
    expect(save.disabled).toBe(true);
    type(within(form).getByLabelText("Cash amount"), "0");
    expect(save.disabled).toBe(true);
  });

  it("blocks withholding above what is left to withhold", async () => {
    api();
    renderWithProviders(<InvoicesPage />);
    const { form } = await openPayment("INV-2026-0001");
    const save = within(form).getByRole("button", { name: "Record payment" }) as HTMLButtonElement;
    type(within(form).getByLabelText("Withholding amount"), "20001");
    type(within(form).getByLabelText("Cash amount"), "1000");
    expect(save.disabled).toBe(true);
    expect(form.textContent).toContain("more than what is left to withhold");
    type(within(form).getByLabelText("Withholding amount"), "20000");
    expect(save.disabled).toBe(false);
  });

  it("shows a translated service error", async () => {
    api({ "POST /invoices/d2/payments": () => json({ error: "payment_exceeds_outstanding" }, 409) });
    renderWithProviders(<InvoicesPage />);
    const { form } = await openPayment("INV-2026-0001");
    click(within(form).getByRole("button", { name: "Record payment" }));
    expect((await within(form).findByRole("alert")).textContent).toContain("The payment is more than what is outstanding.");
  });
});

describe("permissions", () => {
  it("hides manage actions with read-only access", async () => {
    api({}, [...FINANCE_PERMS, "finance.invoices.read", "finance.contacts.read", "finance.accounts.read"]);
    renderWithProviders(<InvoicesPage />);
    expect(screen.queryByRole("button", { name: "New invoice" })).toBeNull();
    click(await screen.findByRole("button", { name: "Draft" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Jasa");
    for (const name of ["Post", "Edit", "Delete"]) expect(within(dialog).queryByRole("button", { name })).toBeNull();
  });

  it("hides create, edit and payment actions without finance.accounts.read and says why", async () => {
    api({}, PERMS.filter((p) => p !== "finance.accounts.read"));
    renderWithProviders(<InvoicesPage />);
    expect(await screen.findByTestId("needs-accounts")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New invoice" })).toBeNull();
    click(await screen.findByRole("button", { name: "Draft" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Jasa");
    expect(within(dialog).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(dialog).getByTestId("needs-accounts")).toBeTruthy();
  });

  it("hides recording a payment without the payments permission", async () => {
    api({}, PERMS.filter((p) => p !== "finance.payments.manage"));
    renderWithProviders(<InvoicesPage />);
    click(await screen.findByRole("button", { name: "INV-2026-0001" }));
    const dialog = await screen.findByRole("dialog");
    // manage rights are there (void), payment rights are not
    await within(dialog).findByRole("button", { name: "Void" });
    expect(within(dialog).queryByRole("button", { name: "Record payment" })).toBeNull();
  });
});
