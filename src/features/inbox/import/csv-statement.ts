// Reads a bank statement CSV. It never guesses a figure: a row whose date or amount cannot be
// read is counted as unreadable instead. Ported from the mobile app (features/inbox/domain/csv.ts);
// amounts go through the web's parseAmount, which keeps cents for non-rupiah wallets.
import { parseAmount } from '@/features/currency/money';

const pad = (n: number) => String(n).padStart(2, '0');
const toDateString = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** A real calendar date in YYYY-MM-DD (no 31 February). */
const isDateString = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  return toDateString(new Date(y, m - 1, d)) === value;
};

export interface StatementRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number;
}

export interface Statement {
  /** Money going out: the only rows that become drafts. */
  rows: StatementRow[];
  incoming: number;
  unreadable: number;
}

/** Splits CSV text, honouring quotes. The delimiter is the one most used in the first lines. */
export function splitCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, ''); // spreadsheet exports often start with a BOM
  const sample = clean.split('\n').slice(0, 15).join('\n').replace(/"[^"]*"/g, '');
  const count = (mark: string) => sample.split(mark).length - 1;
  const delimiter = [';', '\t', ','].reduce((best, mark) => (count(mark) > count(best) ? mark : best));

  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (clean[i + 1] === '"') cell += clean[++i];
      else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (char === delimiter || char === '\n') {
      rows.at(-1)!.push(cell.trim());
      cell = '';
      if (char === '\n') rows.push([]);
    } else if (char !== '\r') {
      cell += char;
    }
  }
  rows.at(-1)!.push(cell.trim());
  return rows.filter((row) => row.some(Boolean));
}

// English and Indonesian month names, by their first three letters.
const MONTH_NUMBERS: Record<string, number> = {
  jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7,
  aug: 8, agu: 8, ags: 8, sep: 9, oct: 10, okt: 10, nov: 11, nop: 11, dec: 12, des: 12,
};
const monthNumber = (name: string) => MONTH_NUMBERS[name.toLowerCase().slice(0, 3)] ?? 0;

/** Day comes before month (Indonesian statements). Without a year: the latest past occurrence. */
export function readDate(value: string, today: string): string | null {
  const text = value.replace(/^'/, '').trim();
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const local = text.match(/^(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]{3,})(?:[-/ ](\d{4}|\d{2}))?(?!\d)/);
  let year: number | null;
  let month: number;
  let day: number;
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (local) {
    day = Number(local[1]);
    month = /\d/.test(local[2]) ? Number(local[2]) : monthNumber(local[2]);
    year = local[3] ? Number(local[3].length === 2 ? `20${local[3]}` : local[3]) : null;
  } else {
    return null;
  }
  const build = (y: number) => {
    const result = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return isDateString(result) ? result : null;
  };
  if (year !== null) return build(year);
  const thisYear = Number(today.slice(0, 4));
  const candidate = build(thisYear);
  return candidate && candidate <= today ? candidate : build(thisYear - 1);
}

interface Money {
  amount: number;
  /** "out" or "in" when the cell itself says so: DB / CR, or a minus sign. */
  mark: 'out' | 'in' | null;
  negative: boolean;
}

function readMoney(value: string): Money {
  const negative = /^\s*(-|\()|-\s*$/.test(value.replace(/rp\.?/i, ''));
  const mark = /\b(db|debit|debet)\b|\bD$/i.test(value)
    ? 'out'
    : /\b(cr|kr|credit|kredit)\b|\bK$/i.test(value)
      ? 'in'
      : null;
  return { amount: parseAmount(value.replace(/-/g, '')) || 0, mark, negative };
}

const HEADERS = {
  date: /^(tanggal|tgl|date|transaction date|posting date|waktu|trx date)/i,
  description: /(keterangan|deskripsi|description|uraian|remark|berita|detail|merchant|^transaksi$|catatan)/i,
  debit: /^(debit|debet|keluar|uang keluar|withdrawal|pengeluaran)/i,
  credit: /^(kredit|credit|masuk|uang masuk|deposit|pemasukan)/i,
  amount: /(jumlah|nominal|amount|mutasi|nilai)/i,
  kind: /^(jenis|tipe|type|d\/?k|db\/?cr|cr\/?db|dc|mutation type)$/i,
};

/** Null when no header row with a date and an amount column can be found. */
export function parseStatement(text: string, today = toDateString(new Date())): Statement | null {
  const table = splitCsv(text);
  const find = (row: string[], pattern: RegExp) => row.findIndex((cell) => pattern.test(cell.trim()));
  const headerIndex = table.slice(0, 20).findIndex(
    (row) =>
      find(row, HEADERS.date) >= 0 &&
      (find(row, HEADERS.amount) >= 0 || find(row, HEADERS.debit) >= 0),
  );
  if (headerIndex < 0) return null;

  const header = table[headerIndex];
  const column = {
    date: find(header, HEADERS.date),
    description: find(header, HEADERS.description),
    debit: find(header, HEADERS.debit),
    credit: find(header, HEADERS.credit),
    amount: find(header, HEADERS.amount),
    kind: find(header, HEADERS.kind),
  };
  const body = table.slice(headerIndex + 1);
  // A file that writes some amounts as negative uses the sign for the direction.
  const signed =
    column.debit < 0 && body.some((row) => readMoney(row[column.amount] ?? '').negative);

  const result: Statement = { rows: [], incoming: 0, unreadable: 0 };
  for (const row of body) {
    const date = readDate(row[column.date] ?? '', today);
    let amount = 0;
    let incoming = false;
    if (column.debit >= 0) {
      amount = readMoney(row[column.debit] ?? '').amount;
      incoming = amount === 0 && readMoney(row[column.credit] ?? '').amount > 0;
    } else {
      const money = readMoney(row[column.amount] ?? '');
      const kind = column.kind >= 0 ? readMoney(row[column.kind] ?? '').mark : null;
      // Some banks put "DB" or "CR" in the unnamed column right after the amount.
      const beside = readMoney(row[column.amount + 1] ?? '');
      const mark = money.mark ?? kind ?? (header[column.amount + 1] ? null : beside.mark);
      amount = money.amount;
      incoming = mark ? mark === 'in' : signed && !money.negative;
    }

    if (incoming && amount >= 0) result.incoming++;
    else if (!date || amount <= 0) result.unreadable++;
    else {
      result.rows.push({ date, amount, description: row[column.description] || '' });
    }
  }
  return result;
}

const keyOf = (row: StatementRow) => `${row.date}|${row.amount}|${row.description.toLowerCase()}`;

/**
 * Marks rows already imported earlier. Counted, not just matched: two identical purchases in one
 * file stay two, and only as many as were imported before are marked.
 */
export function markImported(rows: StatementRow[], imported: StatementRow[]) {
  const left = new Map<string, number>();
  for (const row of imported) left.set(keyOf(row), (left.get(keyOf(row)) ?? 0) + 1);
  return rows.map((row) => {
    const count = left.get(keyOf(row)) ?? 0;
    if (count > 0) left.set(keyOf(row), count - 1);
    return { ...row, imported: count > 0 };
  });
}
