import { describe, expect, it } from "bun:test";
import { createHandler } from "./handler";
import { monthRange, period } from "./tax";
import { amount, cell, ddmmyyyy, percent, toCsv } from "./tax-csv";

const TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER = "11111111-1111-1111-1111-111111111111";

interface Call { method: string; url: URL }

function setup(db: Record<string, any> = {}, permissions = ["finance.tax.read"]) {
  const calls: Call[] = [];
  const env: Record<string, string> = {
    TENANT_SERVICE_URL: "https://tenant.example/functions/v1/tenant",
    SUPABASE_URL: "https://finance.example",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
  };
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    if (url.origin === "https://tenant.example") {
      return Response.json({ tenant_id: TENANT, user_id: USER, email: "a@b.id", role: { id: "r", name: "x", is_system: false }, permissions });
    }
    calls.push({ method: init.method ?? "GET", url });
    const answer = db[`${init.method ?? "GET"} ${url.pathname.replace("/rest/v1/", "")}`];
    return new Response(JSON.stringify(typeof answer === "function" ? answer(url) : answer ?? []), { status: 200 });
  }) as typeof fetch;
  const handle = createHandler({ env: (n) => env[n], fetch: fakeFetch });
  const get = async (path: string) => {
    const r = await handle(new Request(`https://finance.example/functions/v1/finance/tenants/${TENANT}${path}`, { headers: { authorization: "Bearer t" } }));
    return { status: r.status, headers: r.headers, text: await r.text() };
  };
  const json = async (path: string) => {
    const r = await get(path);
    return { status: r.status, body: JSON.parse(r.text) };
  };
  return { get, json, calls };
}

const inv = (o: object) => ({
  id: "i1", number: "INV-2026-0001", date: "2026-03-05", ppn_mode: "FULL", subtotal: 1000000, dpp: 1000000, ppn: 120000,
  contacts: { name: "PT Maju", npwp: "01.234", nik: null, address: "Jl. A" }, ...o,
});

describe("helpers", () => {
  it("month range", () => {
    expect(monthRange(2026, 3)).toEqual({ from: "2026-03-01", to: "2026-04-01" });
    expect(monthRange(2026, 12)).toEqual({ from: "2026-12-01", to: "2027-01-01" });
  });
  it("validates period", () => {
    expect(() => period({ year: "1999", month: "1" })).toThrow();
    expect(() => period({ year: "2026", month: "13" })).toThrow();
    expect(() => period({ year: "2026", month: "x" })).toThrow();
    expect(period({ year: "2026", month: "2" }).to).toBe("2026-03-01");
  });
  it("formats", () => {
    expect(ddmmyyyy("2026-03-05")).toBe("05/03/2026");
    expect(amount(1200000)).toBe("1200000");
    expect(amount(10.5)).toBe("10.50");
    expect(percent(0.0175)).toBe("1.75");
    expect(percent(0.02)).toBe("2");
  });
  it("quotes commas, quotes and newlines, CRLF", () => {
    expect(toCsv(["a", "b"], [['x,y', 'say "hi"'], ["l1\nl2", null]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n"l1\nl2",\r\n');
  });
});

describe("tax routes", () => {
  it("refuses without finance.tax.read", async () => {
    const { json, calls } = setup({}, ["finance.reports.read"]);
    expect(await json("/tax/presets")).toMatchObject({ status: 403 });
    expect(calls).toEqual([]);
  });

  it("lists presets", async () => {
    const r = await setup().json("/tax/presets");
    expect(r.body.items[0]).toMatchObject({ key: "PPH23_JASA", rate: 0.02 });
  });

  it("validates year, month, type and side", async () => {
    const { json } = setup();
    expect((await json("/tax/ppn?year=1990&month=1")).body.error).toBe("invalid_year");
    expect((await json("/tax/ppn?year=2026&month=0")).body.error).toBe("invalid_month");
    expect((await json("/tax/withholding?year=2026&month=3&type=X&side=withheld_by_us")).status).toBe(400);
    expect((await json("/tax/withholding?year=2026&month=3&type=PPH23&side=nope")).status).toBe(400);
  });

  it("recaps PPN with totals, net and the right query", async () => {
    const { json, calls } = setup({
      "GET invoices": [inv({}), inv({ id: "i2", number: "INV-2026-0002", ppn: 60000, dpp: 500000 })],
      "GET bills": [inv({ id: "b1", number: "BILL-1", ppn: 50000, dpp: 416666, contacts: [{ name: "Vendor", npwp: null }] })],
    });
    const r = await json("/tax/ppn?year=2026&month=3");
    expect(r.body).toMatchObject({ total_output: 180000, total_input: 50000, net: 130000 });
    expect(r.body.output[0]).toEqual({ invoice_id: "i1", number: "INV-2026-0001", date: "2026-03-05", contact_name: "PT Maju", npwp: "01.234", dpp: 1000000, ppn: 120000 });
    expect(r.body.input[0]).toMatchObject({ bill_id: "b1", contact_name: "Vendor", npwp: null });
    const q = calls[0].url.searchParams;
    expect(q.getAll("date")).toEqual(["gte.2026-03-01", "lt.2026-04-01"]);
    expect(q.get("status")).toBe("in.(POSTED,PARTIAL,PAID)");
    expect(q.get("ppn_mode")).toBe("neq.NONE");
    expect(q.get("tenant_id")).toBe(`eq.${TENANT}`);
    expect(calls.map((c) => c.url.pathname)).toEqual(["/rest/v1/invoices", "/rest/v1/bills"]);
  });

  const payments = [
    { id: "p1", date: "2026-03-10", document_id: "d1", wht_amount: 20000, wht_base: 1000000 },
    { id: "p2", date: "2026-03-11", document_id: "d2", wht_amount: 5000, wht_base: 250000 },
  ];
  const doc = { id: "d1", number: "BILL-2026-0001", date: "2026-02-20", wht_rate: 0.02, wht_preset: "PPH23_JASA", contacts: { name: "CV Jasa", npwp: "09.876", nik: null } };

  it("withholding by us uses bills and payments", async () => {
    const { json, calls } = setup({ "GET payments": payments, "GET bills": [doc] });
    const r = await json("/tax/withholding?year=2026&month=3&type=PPH23&side=withheld_by_us");
    expect(r.body).toEqual({
      type: "PPH23", side: "withheld_by_us", total: 20000,
      items: [{ payment_id: "p1", date: "2026-03-10", document_number: "BILL-2026-0001", contact_name: "CV Jasa", npwp: "09.876", nik: null, base: 1000000, rate: 0.02, amount: 20000 }],
    });
    const pay = calls[0].url.searchParams;
    expect(pay.get("document_type")).toBe("eq.BILL");
    expect(pay.get("wht_amount")).toBe("gt.0");
    expect(pay.get("status")).toBe("eq.ACTIVE"); // voided payments are not in the recap
    expect(calls[1].url.pathname).toBe("/rest/v1/bills");
    expect(calls[1].url.searchParams.get("wht_type")).toBe("eq.PPH23");
    expect(calls[1].url.searchParams.get("id")).toBe("in.(d1,d2)");
  });

  it("withheld from us uses invoices", async () => {
    const { json, calls } = setup({ "GET payments": [payments[0]], "GET invoices": [doc] });
    const r = await json("/tax/withholding?year=2026&month=3&type=PPH4_2&side=withheld_from_us");
    expect(r.body.items).toHaveLength(1);
    expect(calls[0].url.searchParams.get("document_type")).toBe("eq.INVOICE");
    expect(calls[1].url.pathname).toBe("/rest/v1/invoices");
    expect(calls[1].url.searchParams.get("wht_type")).toBe("eq.PPH4_2");
  });

  it("skips the document query when no payments", async () => {
    const { json, calls } = setup();
    expect((await json("/tax/withholding?year=2026&month=3&type=PPH23&side=withheld_by_us")).body).toMatchObject({ items: [], total: 0 });
    expect(calls).toHaveLength(1);
  });

  it("exports e-Faktur CSV", async () => {
    const { get } = setup({
      "GET invoices": [
        inv({ contacts: { name: 'PT "Maju", Jaya', npwp: "01.234", nik: null, address: "Jl. A\nNo 1" } }),
        inv({ id: "i2", number: "INV-2026-0002", date: "2026-03-20", ppn_mode: "DPP_NILAI_LAIN", subtotal: 1200000, dpp: 1100000, ppn: 132000, contacts: { name: "Budi", npwp: null, nik: "3171", address: null } }),
      ],
    });
    const r = await get("/tax/export/efaktur.csv?year=2026&month=3");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/csv");
    expect(r.headers.get("content-disposition")).toContain('filename="efaktur-2026-03.csv"');
    expect(r.text).toBe(
      "Tanggal Faktur,Jenis Faktur,Kode Transaksi,Referensi,NPWP/NIK Pembeli,Nama Pembeli,Alamat Pembeli,DPP,DPP Nilai Lain,Tarif PPN,PPN\r\n" +
      '05/03/2026,Normal,01,INV-2026-0001,01.234,"PT ""Maju"", Jaya","Jl. A\nNo 1",1000000,0,12,120000\r\n' +
      "20/03/2026,Normal,04,INV-2026-0002,3171,Budi,,1200000,1100000,12,132000\r\n",
    );
  });

  it("exports Bupot CSV", async () => {
    const { get } = setup({ "GET payments": [payments[0]], "GET bills": [{ ...doc, wht_rate: 0.0175 }] });
    const r = await get("/tax/export/bupot.csv?year=2026&month=3&type=PPH23");
    expect(r.headers.get("content-disposition")).toContain('filename="bupot-pph23-2026-03.csv"');
    expect(r.text).toBe(
      "Masa Pajak,Tahun Pajak,NPWP/NIK Penerima Penghasilan,Nama Penerima Penghasilan,Kode Objek Pajak,DPP,Tarif,PPh Dipotong,Dokumen Referensi,Tanggal Dokumen\r\n" +
      "3,2026,09.876,CV Jasa,24-104-14,1000000,1.75,20000,BILL-2026-0001,20/02/2026\r\n",
    );
    // no preset, or a preset without a code: blank
    for (const wht_preset of [null, "PPH4_2_KONSTRUKSI_KECIL"]) {
      const none = await setup({ "GET payments": [payments[0]], "GET bills": [{ ...doc, wht_preset }] }).get("/tax/export/bupot.csv?year=2026&month=3&type=PPH23");
      expect(none.text.split("\r\n")[1]).toStartWith("3,2026,09.876,CV Jasa,,1000000,");
    }
  });

  it("two partial payments report bases that add up to the document subtotal", async () => {
    const parts = [
      { id: "p1", date: "2026-03-10", document_id: "d1", wht_amount: 7000, wht_base: 350000 },
      { id: "p2", date: "2026-03-12", document_id: "d1", wht_amount: 13000, wht_base: 650000 },
    ];
    const { json } = setup({ "GET payments": parts, "GET bills": [doc] });
    const r = await json("/tax/withholding?year=2026&month=3&type=PPH23&side=withheld_by_us");
    expect(r.body.items.map((i: any) => i.base)).toEqual([350000, 650000]);
    expect(r.body.items.reduce((s: number, i: any) => s + i.base, 0)).toBe(1000000);
    expect(r.body.items.every((i: any) => !("tax_object_code" in i))).toBe(true);
  });

  it("CSV cells that a spreadsheet would run as formulas get a leading quote", () => {
    expect(cell("=1+1")).toBe("'=1+1");
    expect(cell("+62812")).toBe("'+62812");
    expect(cell("-5")).toBe("'-5");
    expect(cell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(cell("\tx")).toBe("'\tx");
    expect(cell("\rx")).toBe(`"'\rx"`);
    expect(cell('=HYPERLINK("u","x"),y')).toBe(`"'=HYPERLINK(""u"",""x""),y"`);
    expect(cell("PT -Maju=")).toBe("PT -Maju=");
    expect(cell(-5)).toBe("-5"); // numbers are numbers
    expect(toCsv(["n"], [["=cmd"]])).toBe("n\r\n'=cmd\r\n");
  });

  it("bupot requires a valid type", async () => {
    expect((await setup().get("/tax/export/bupot.csv?year=2026&month=3")).status).toBe(400);
  });
});
