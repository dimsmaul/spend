// Reads a BCA e-Statement ("Laporan Mutasi Rekening", Tahapan) from the text items of its PDF.
// Pure: it takes positioned text and returns rows, so it is tested without any PDF.
// Nothing is returned unless every printed balance and the footer totals agree with the rows.

/** One piece of text on a page. `x`/`y` are PDF points from the bottom left; `width` is its length. */
export interface PdfTextItem {
  page: number;
  x: number;
  y: number;
  width: number;
  str: string;
}

export interface StatementRow {
  /** Position in the statement, from 0. With the account and period it identifies the row. */
  index: number;
  date: string; // YYYY-MM-DD
  type: "INCOME" | "EXPENSE";
  amount: number; // rupiah
  /** Readable text: the transaction type and the useful part of the details. */
  description: string;
  /** Every detail line as printed. */
  lines: string[];
}

export interface BcaStatement {
  /** Only the last 4 digits are kept: the full number is not needed and stays private. */
  accountLast4: string;
  period: string; // YYYY-MM
  rows: StatementRow[];
}

// Column positions on the BCA layout, in points. Amounts are right-aligned, so they are told
// apart by where they end, not where they start.
const DATE_MAX_X = 80;
const TYPE_MAX_X = 190;
const DETAIL_MAX_X = 300;
const MUTASI_RIGHT = [420, 450] as const;
const SALDO_MIN_RIGHT = 540;
const DB_X = [436, 460] as const;
/** Pieces of one printed line can sit a little apart vertically. */
const LINE_TOLERANCE = 3;

const MONTHS = ["JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI", "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"];
const MONEY = /^\d{1,3}(?:,\d{3})*\.\d{2}$/;
const DATE = /^(\d{2})\/(\d{2})$/;

/** Detail lines that are references or numbers, not something a person reads. */
const NOISE = [
  /^TGL: ?\d{2}\/\d{2}$/,
  /^TANGGAL ?: ?\d{2}\/\d{2}$/,
  /^\d{4}\/[A-Z]+\/WS\d+$/,
  /^[\d\s.,/:-]*$/,
];

export class StatementError extends Error {
  /** Where it went wrong (a date, or "opening"), for debugging; the message is a translation key. */
  readonly detail: string;
  constructor(code: "notBca" | "noRows" | "layout" | "balance" | "totals", detail = "") {
    super(`inbox.pdfErrors.${code}`);
    this.detail = detail;
  }
}

/** "1,250.00" as whole cents, so balances add up exactly. */
const cents = (money: string) => Number(money.replace(/[,.]/g, ""));

interface Line {
  page: number;
  y: number;
  items: PdfTextItem[];
}

/** Items grouped into printed lines, top to bottom, each line left to right. */
export function linesOf(items: PdfTextItem[]): Line[] {
  const sorted = items
    .filter((item) => item.str.trim())
    .sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const item of sorted) {
    const last = lines.at(-1);
    if (last && last.page === item.page && Math.abs(last.y - item.y) <= LINE_TOLERANCE) last.items.push(item);
    else lines.push({ page: item.page, y: item.y, items: [item] });
  }
  for (const line of lines) line.items.sort((a, b) => a.x - b.x);
  return lines;
}

const text = (line: Line, from: number, to: number) =>
  line.items.filter((i) => i.x >= from && i.x < to).map((i) => i.str.trim()).join(" ").trim();

const moneyEndingIn = (line: Line, [min, max]: readonly [number, number]) =>
  line.items.find((i) => MONEY.test(i.str.trim()) && i.x + i.width >= min && i.x + i.width <= max);

function describe(type: string, lines: string[]): string {
  const useful = lines
    .filter((line) => !NOISE.some((pattern) => pattern.test(line)))
    // QR payments print the amount glued to the merchant: "00000.00WARUNG MAKAN".
    .map((line) => line.replace(/^\d+\.\d{2}(?=\S)/, ""));
  return [type, ...useful].join(" ").replace(/\s+/g, " ").trim().slice(0, 200);
}

interface Draft {
  day: string;
  month: string;
  type: string;
  lines: string[];
  amount: number; // cents
  debit: boolean;
  /** The balance printed on this row, when there is one (BCA prints it at the end of a day). */
  saldo?: number;
}

export function parseBcaStatement(items: PdfTextItem[]): BcaStatement {
  const lines = linesOf(items);
  const all = (line: Line) => line.items.map((i) => i.str.trim()).join(" ");

  const accountLine = lines.find((l) => /NO\. REKENING/.test(all(l)));
  const periodLine = lines.find((l) => /PERIODE/.test(all(l)));
  const account = accountLine && all(accountLine).match(/(\d{6,})\s*$/)?.[1];
  const periodMatch = periodLine && all(periodLine).match(/PERIODE\s*:\s*([A-Z]+)\s+(\d{4})/);
  const month = periodMatch ? MONTHS.indexOf(periodMatch[1]) + 1 : 0;
  if (!account || !periodMatch || !month) throw new StatementError("notBca");
  const year = Number(periodMatch[2]);

  let opening: number | undefined;
  const drafts: Draft[] = [];
  const footer: Record<string, { amount: number; count?: number }> = {};
  let inTable = false;
  let lastPage = 0;

  for (const line of lines) {
    if (line.page !== lastPage) {
      // Each page repeats the address and notes above the column titles.
      inTable = false;
      lastPage = line.page;
    }
    const whole = all(line);
    if (/^TANGGAL\s+KETERANGAN/.test(whole)) {
      inTable = true;
      continue;
    }
    if (!inTable || /^Bersambung/.test(whole)) continue;

    // The totals block under the last row: label, then amount, then (for CR/DB) a count.
    const label = whole.match(/^(SALDO AWAL|MUTASI CR|MUTASI DB|SALDO AKHIR)\s*:/)?.[1];
    if (label && line.items[0].x > DATE_MAX_X) {
      const money = line.items.find((i) => MONEY.test(i.str.trim()));
      const count = line.items.filter((i) => /^\d+$/.test(i.str.trim())).at(-1);
      if (money) footer[label] = { amount: cents(money.str.trim()), count: count ? Number(count.str) : undefined };
      continue;
    }

    const first = line.items[0];
    const date = first.x < DATE_MAX_X ? first.str.trim().match(DATE) : null;
    const type = text(line, DATE_MAX_X, TYPE_MAX_X);
    const detail = text(line, TYPE_MAX_X, DETAIL_MAX_X);
    const saldoItem = moneyEndingIn(line, [SALDO_MIN_RIGHT, Infinity]);

    if (date && type === "SALDO AWAL") {
      if (saldoItem) opening = cents(saldoItem.str.trim());
      continue;
    }
    if (date) {
      const mutasi = moneyEndingIn(line, MUTASI_RIGHT);
      if (!mutasi) throw new StatementError("layout", date[0]);
      drafts.push({
        day: date[1],
        month: date[2],
        type,
        lines: detail ? [detail] : [],
        amount: cents(mutasi.str.trim()),
        debit: line.items.some((i) => i.str.trim() === "DB" && i.x >= DB_X[0] && i.x <= DB_X[1]),
        saldo: saldoItem ? cents(saldoItem.str.trim()) : undefined,
      });
      continue;
    }
    // A line without a date continues the transaction above, even across a page break.
    const continued = [text(line, DATE_MAX_X, TYPE_MAX_X), detail].filter(Boolean);
    if (drafts.length) drafts.at(-1)!.lines.push(...continued);
  }

  if (!drafts.length) throw new StatementError("noRows");
  if (opening === undefined || footer["SALDO AWAL"]?.amount !== opening) throw new StatementError("balance", "opening");

  // Every balance BCA printed has to follow from the rows before it.
  let balance = opening;
  for (const draft of drafts) {
    balance += draft.debit ? -draft.amount : draft.amount;
    if (draft.saldo !== undefined && draft.saldo !== balance) {
      throw new StatementError("balance", `${draft.day}/${draft.month}`);
    }
  }
  const sum = (debit: boolean) => drafts.filter((d) => d.debit === debit).reduce((s, d) => s + d.amount, 0);
  const count = (debit: boolean) => drafts.filter((d) => d.debit === debit).length;
  const totalsAgree =
    footer["SALDO AKHIR"]?.amount === balance &&
    footer["MUTASI CR"]?.amount === sum(false) && footer["MUTASI CR"]?.count === count(false) &&
    footer["MUTASI DB"]?.amount === sum(true) && footer["MUTASI DB"]?.count === count(true);
  if (!totalsAgree) throw new StatementError("totals");

  return {
    accountLast4: account.slice(-4),
    period: `${year}-${String(month).padStart(2, "0")}`,
    rows: drafts.map((draft, index) => {
      // A January statement can list the last days of December.
      const rowYear = Number(draft.month) > month ? year - 1 : year;
      return {
        index,
        date: `${rowYear}-${draft.month}-${draft.day}`,
        type: draft.debit ? "EXPENSE" : "INCOME",
        amount: draft.amount / 100,
        description: describe(draft.type, draft.lines),
        lines: draft.lines,
      };
    }),
  };
}
