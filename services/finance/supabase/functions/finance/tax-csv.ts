// Pure CSV builders for the Coretax-style exports (rows -> RFC 4180 text, CRLF, comma separated).
// Column titles follow the DJP Coretax import templates as far as we know them; verify before filing.

export type Cell = string | number | null | undefined;

/**
 * Quote when the value has a comma, quote, CR or LF. A string that a spreadsheet would read as a formula
 * (starts with = + - @, tab or CR) gets a leading ' so it opens as text. Numbers are never prefixed.
 */
export const cell = (v: Cell) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (header: string[], rows: Cell[][]) =>
  [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

/** YYYY-MM-DD -> DD/MM/YYYY. */
export const ddmmyyyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Plain number: whole rupiah without decimals, otherwise 2 decimals; no thousand separators. */
export const amount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** 0.0175 -> "1.75" (percent, trimmed). */
export const percent = (fraction: number) => String(Math.round(fraction * 1e6) / 1e4);

export const EFAKTUR_HEADER = [
  "Tanggal Faktur", "Jenis Faktur", "Kode Transaksi", "Referensi", "NPWP/NIK Pembeli",
  "Nama Pembeli", "Alamat Pembeli", "DPP", "DPP Nilai Lain", "Tarif PPN", "PPN",
];

export interface EfakturRow {
  date: string;
  number: string | null;
  buyer_id: string | null;
  buyer_name: string;
  buyer_address: string | null;
  subtotal: number;
  dpp: number;
  ppn: number;
  ppn_mode: string;
}

export const efakturCsv = (rows: EfakturRow[]) =>
  toCsv(EFAKTUR_HEADER, rows.map((r) => {
    const lain = r.ppn_mode === "DPP_NILAI_LAIN";
    return [
      ddmmyyyy(r.date), "Normal", lain ? "04" : "01", r.number, r.buyer_id, r.buyer_name, r.buyer_address,
      amount(r.subtotal), lain ? amount(r.dpp) : "0", "12", amount(r.ppn),
    ];
  }));

export const BUPOT_HEADER = [
  "Masa Pajak", "Tahun Pajak", "NPWP/NIK Penerima Penghasilan", "Nama Penerima Penghasilan",
  "Kode Objek Pajak", "DPP", "Tarif", "PPh Dipotong", "Dokumen Referensi", "Tanggal Dokumen",
];

export interface BupotRow {
  year: number;
  month: number;
  recipient_id: string | null;
  name: string;
  /** Kode Objek Pajak of the document's preset, if any. */
  tax_object_code?: string | null;
  base: number;
  rate: number;
  amount: number;
  document_number: string | null;
  document_date: string;
}

// Kode Objek Pajak comes from the document's wht_preset; blank when it has none or the preset has no code.
export const bupotCsv = (rows: BupotRow[]) =>
  toCsv(BUPOT_HEADER, rows.map((r) => [
    r.month, r.year, r.recipient_id, r.name, r.tax_object_code ?? "", amount(r.base), percent(r.rate), amount(r.amount),
    r.document_number, ddmmyyyy(r.document_date),
  ]));
