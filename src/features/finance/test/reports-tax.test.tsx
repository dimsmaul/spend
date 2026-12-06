import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import React from "react";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { FinanceReportsPage, TaxPage } from "@/features/finance";
import {
  ACCOUNTS,
  READ_ONLY_PERMS,
  click,
  mockApi,
  openTab,
  pickOption,
  renderWithProviders,
  setupFinanceWorld,
} from "./harness";

const ref = (id: string, code: string, name: string, type: string) => ({ id, code, name, type });
const KAS = ref("a1", "1-1100", "Kas", "ASSET");
const REV = ref("a2", "4-1000", "Pendapatan Usaha", "REVENUE");

beforeEach(() => {
  setupFinanceWorld();
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("reports", () => {
  it("renders trial balance rows and totals", async () => {
    const calls = mockApi({
      "GET /reports/trial-balance": () => ({
        items: [
          { account: KAS, opening: 0, debit: 1500, credit: 500, closing: 1000 },
          { account: REV, opening: 0, debit: 0, credit: 1000, closing: -1000 },
        ],
      }),
    });
    renderWithProviders(<FinanceReportsPage />);
    const row = await screen.findByTestId("tb-1-1100");
    expect(row.textContent).toContain("Kas");
    expect(row.textContent).toContain("1,500");
    expect(screen.getByTestId("tb-4-1000").textContent).toContain("-Rp 1,000");
    const q = calls.find((c) => c.key === "GET /reports/trial-balance")!.query;
    expect(q.get("from")).toMatch(/^\d{4}-01-01$/);
    expect(q.get("to")).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it("shows the general ledger with a running balance", async () => {
    mockApi({
      "GET /accounts": () => ({ items: ACCOUNTS, total: 3 }),
      "GET /reports/trial-balance": () => ({ items: [] }),
      "GET /reports/general-ledger": () => ({
        account: KAS, from: "", to: "", opening: 200,
        items: [{ entry_id: "e1", number: "JV-1", date: "2026-02-01", entry_memo: "Sale", memo: null, debit: 300, credit: 0, balance: 500 }],
      }),
    });
    renderWithProviders(<FinanceReportsPage />);
    await openTab("General ledger");
    click(await screen.findByRole("combobox", { name: "Account" }));
    pickOption(await screen.findByRole("option", { name: "1-1100 Kas" }));
    const table = await screen.findByTestId("general-ledger");
    await waitFor(() => expect(table.textContent).toContain("JV-1"));
    expect(table.textContent).toContain("200");
    expect(table.textContent).toContain("500");
  });

  it("shows the balance sheet and profit and loss", async () => {
    mockApi({
      "GET /reports/trial-balance": () => ({ items: [] }),
      "GET /reports/balance-sheet": () => ({
        as_of: "2026-12-31",
        assets: { items: [{ account: KAS, balance: 1000 }], total: 1000 },
        liabilities: { items: [], total: 0 },
        equity: { items: [], total: 1000, retained_profit: 250, current_profit: 750, current_profit_from: "2026-01-01" },
      }),
      "GET /reports/profit-loss": () => ({
        from: "", to: "", revenue: { items: [{ account: REV, amount: 1000 }], total: 1000 },
        expense: { items: [], total: 0 }, net: 1000,
      }),
    });
    renderWithProviders(<FinanceReportsPage />);
    await openTab("Balance sheet");
    expect((await screen.findByTestId("bs-assets-total")).textContent).toContain("1,000");
    const equity = screen.getByTestId("bs-equity").textContent!;
    expect(equity).toMatch(/Retained profit \(before .*2026.*\)Rp\s?250/);
    expect(equity).toMatch(/Current profit \(from .*2026.*\)Rp\s?750/);
    await openTab("Profit and loss");
    expect((await screen.findByTestId("pl-net")).textContent).toContain("1,000");
  });

  it("needs the reports permission", async () => {
    mockApi({}, ["finance.accounts.read"]);
    renderWithProviders(<FinanceReportsPage />);
    expect(await screen.findByTestId("finance-forbidden")).toBeTruthy();
  });
});

describe("tax", () => {
  const PPN = {
    output: [{ invoice_id: "i1", number: "INV-1", date: "2026-05-02", contact_name: "PT Pembeli", npwp: "01", dpp: 1000000, ppn: 120000 }],
    input: [{ bill_id: "b1", number: "BILL-1", date: "2026-05-03", contact_name: "PT Pemasok", npwp: "02", dpp: 500000, ppn: 60000 }],
    total_output: 120000,
    total_input: 60000,
    net: 60000,
  };

  it("shows PPN rows, totals and the kurang bayar net", async () => {
    const calls = mockApi({ "GET /tax/ppn": () => PPN });
    renderWithProviders(<TaxPage />);
    expect((await screen.findByTestId("ppn-output-total")).textContent).toContain("120,000");
    expect(screen.getByTestId("ppn-input-total").textContent).toContain("60,000");
    expect(screen.getByTestId("ppn-net").textContent).toContain("Net PPN to pay (kurang bayar)");
    expect(screen.getByTestId("ppn-net-amount").textContent).toContain("60,000");
    expect(screen.getByTestId("ppn-output").textContent).toContain("PT Pembeli");
    const q = calls.find((c) => c.key === "GET /tax/ppn")!.query;
    expect(q.get("year")).toBe(String(new Date().getFullYear()));
    expect(q.get("month")).toBe(String(new Date().getMonth() + 1));
  });

  it("labels a negative net as lebih bayar", async () => {
    mockApi({ "GET /tax/ppn": () => ({ ...PPN, net: -25000 }) });
    renderWithProviders(<TaxPage />);
    expect((await screen.findByTestId("ppn-net")).textContent).toContain("overpaid (lebih bayar)");
    expect(screen.getByTestId("ppn-net-amount").textContent).toContain("25,000");
  });

  it("shows withholding with the base note and no base sum", async () => {
    const calls = mockApi({
      "GET /tax/ppn": () => PPN,
      "GET /tax/withholding": () => ({
        type: "PPH23", side: "withheld_by_us", total: 40000,
        items: [
          { payment_id: "p1", date: "2026-05-05", document_number: "BILL-1", contact_name: "PT Jasa", npwp: "03", nik: null, base: 1000000, rate: 0.02, amount: 20000 },
          { payment_id: "p2", date: "2026-05-20", document_number: "BILL-1", contact_name: "PT Jasa", npwp: "03", nik: null, base: 1000000, rate: 0.02, amount: 20000 },
        ],
      }),
    });
    renderWithProviders(<TaxPage />);
    await openTab("Withholding");
    expect((await screen.findByTestId("wht-total")).textContent).toContain("40,000");
    expect(screen.getByTestId("wht-base-note").textContent).toContain("not summed");
    expect(screen.getByTestId("wht-table").textContent).toContain("2%");
    // base is 1,000,000 on each row, never 2,000,000
    expect(screen.getByTestId("wht-table").textContent).not.toContain("2,000,000");
    const q = calls.find((c) => c.key === "GET /tax/withholding")!.query;
    expect([q.get("type"), q.get("side")]).toEqual(["PPH23", "withheld_by_us"]);
  });

  it("downloads the exports under the right file names", async () => {
    const downloads: string[] = [];
    const created: Blob[] = [];
    (URL as any).createObjectURL = (b: Blob) => (created.push(b), "blob:x");
    (URL as any).revokeObjectURL = () => {};
    const click = spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    const csv = (text: string) => new Response(text, { headers: { "content-type": "text/csv" } });
    const calls = mockApi({
      "GET /tax/ppn": () => PPN,
      "GET /tax/export/efaktur.csv": () => csv("a,b\r\n1,2\r\n"),
      "GET /tax/export/bupot.csv": () => csv("x\r\n"),
    });
    renderWithProviders(<TaxPage />);
    await openTab("Export");
    const note = await screen.findByTestId("coretax-note");
    expect(note.textContent).toContain("DJP Coretax");

    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}`;
    const efaktur = screen.getByRole("button", { name: `Download efaktur-${stamp}.csv` });
    efaktur.click();
    await waitFor(() => expect(downloads).toEqual([`efaktur-${stamp}.csv`]));
    expect(await created[0].text()).toBe("a,b\r\n1,2\r\n");

    screen.getByRole("button", { name: `Download bupot-pph23-${stamp}.csv` }).click();
    await waitFor(() => expect(downloads).toEqual([`efaktur-${stamp}.csv`, `bupot-pph23-${stamp}.csv`]));
    expect(calls.find((c) => c.key === "GET /tax/export/bupot.csv")!.query.get("type")).toBe("PPH23");
    click.mockRestore();
  });

  it("needs the tax permission", async () => {
    mockApi({}, READ_ONLY_PERMS.filter((p) => p !== "finance.tax.read"));
    renderWithProviders(<TaxPage />);
    expect(await screen.findByTestId("finance-forbidden")).toBeTruthy();
  });
});
