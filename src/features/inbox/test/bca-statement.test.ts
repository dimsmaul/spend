// A made-up BCA statement laid out like the real PDF (same columns, two pages, totals block).
import { describe, expect, it } from "bun:test";
import { parseBcaStatement, type PdfTextItem } from "../import/bca-statement";

const CHAR = 5;
const at = (page: number, y: number, x: number, str: string): PdfTextItem => ({ page, x, y, width: str.length * CHAR, str });
/** Right-aligned, like the amount columns. */
const endsAt = (page: number, y: number, right: number, str: string) => at(page, y, right - str.length * CHAR, str);

function header(page: number): PdfTextItem[] {
  return [
    at(page, 796, 167, "REKENING TAHAPAN XPRESI"),
    at(page, 754, 31, "BUDI SANTOSO"),
    at(page, 755, 324, "NO. REKENING"), at(page, 755, 417, ":"), at(page, 755, 435, "1234567890"),
    at(page, 723, 324, "PERIODE"), at(page, 723, 417, ":"), at(page, 723, 435, "MARET 2026"),
    // Notes above the table repeat on every page and contain no transactions.
    at(page, 650, 34, "Apabila nasabah tidak melakukan sanggahan"),
    at(page, 597, 33, "TANGGAL"), at(page, 597, 164, "KETERANGAN"), at(page, 597, 308, "CBG"), at(page, 597, 380, "MUTASI"), at(page, 597, 501, "SALDO"),
  ];
}

function row(page: number, y: number, date: string, type: string, detail: string, amount: string, debit: boolean, saldo?: string) {
  return [
    at(page, y, 45, date), at(page, y, 89, type), at(page, y, 194, detail),
    endsAt(page, y, 437, amount),
    ...(debit ? [at(page, y, 442, "DB")] : []),
    ...(saldo ? [endsAt(page, y, 569, saldo)] : []),
  ];
}

function statement(overrides: { saldo?: string; dbCount?: string } = {}): PdfTextItem[] {
  return [
    ...header(1),
    at(1, 576, 45, "01/03"), at(1, 576, 89, "SALDO AWAL"), endsAt(1, 576, 569, "1,000,000.00"),
    ...row(1, 562, "01/03", "TRSF E-BANKING CR", "0103/FTSCY/WS95000", "2,500,000.00", false),
    at(1, 550, 194, "2500000.00"), // an amount inside the details: never a mutasi
    at(1, 538, 194, "PT CONTOH JAYA"),
    ...row(1, 511, "01/03", "TRANSAKSI DEBIT", "TGL: 01/03", "35,500.00", true, overrides.saldo ?? "3,464,500.00"),
    at(1, 499, 194, "QR 123"),
    at(1, 487, 194, "00000.00WARUNG MAKAN"),
    ...row(1, 473, "02/03", "TARIKAN ATM", "02/03", "200,000.00", true),
    at(1, 35, 400, "Bersambung ke halaman berikut"),
    ...header(2),
    // The ATM withdrawal's details carry over onto page 2.
    at(2, 576, 89, "TANGGAL :01/03"), at(2, 576, 194, "ATM CONTOH"),
    ...row(2, 562, "02/03", "BIAYA ADM", "", "10,000.00", true, "3,254,500.00"),
    at(2, 267, 209, "SALDO AWAL"), at(2, 267, 265, ":"), at(2, 267, 331, "1,000,000.00"),
    at(2, 255, 209, "MUTASI CR"), at(2, 255, 265, ":"), at(2, 255, 320, "2,500,000.00"), at(2, 255, 409, "1"),
    at(2, 243, 209, "MUTASI DB"), at(2, 243, 265, ":"), at(2, 243, 320, "245,500.00"), at(2, 243, 407, overrides.dbCount ?? "3"),
    at(2, 231, 209, "SALDO AKHIR"), at(2, 231, 265, ":"), at(2, 231, 330, "3,254,500.00"),
  ];
}

describe("BCA e-Statement parser", () => {
  it("reads every row with its date, direction, amount and a readable description", () => {
    const parsed = parseBcaStatement(statement());
    expect(parsed.accountLast4).toBe("7890");
    expect(parsed.period).toBe("2026-03");
    expect(parsed.rows.map(({ index, date, type, amount, description }) => ({ index, date, type, amount, description }))).toEqual([
      { index: 0, date: "2026-03-01", type: "INCOME", amount: 2500000, description: "TRSF E-BANKING CR PT CONTOH JAYA" },
      { index: 1, date: "2026-03-01", type: "EXPENSE", amount: 35500, description: "TRANSAKSI DEBIT QR 123 WARUNG MAKAN" },
      { index: 2, date: "2026-03-02", type: "EXPENSE", amount: 200000, description: "TARIKAN ATM ATM CONTOH" },
      { index: 3, date: "2026-03-02", type: "EXPENSE", amount: 10000, description: "BIAYA ADM" },
    ]);
  });

  it("refuses a statement whose printed balance does not follow from its rows", () => {
    expect(() => parseBcaStatement(statement({ saldo: "3,464,600.00" }))).toThrow("inbox.pdfErrors.balance");
  });

  it("refuses a statement whose totals block disagrees with its rows", () => {
    expect(() => parseBcaStatement(statement({ dbCount: "4" }))).toThrow("inbox.pdfErrors.totals");
  });

  it("refuses a file that is not a BCA statement", () => {
    expect(() => parseBcaStatement([at(1, 700, 50, "INVOICE 2026")])).toThrow("inbox.pdfErrors.notBca");
  });
});
