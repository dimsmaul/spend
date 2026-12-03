// Changes the advisor proposes at the end of an answer. Nothing runs until the user confirms it in the app.
// Anything that does not parse cleanly is refused as a whole: a half-read import is worse than none.
import type { Wallet } from '@/types';

export interface ImportRow {
  date: string;
  type: 'INCOME' | 'EXPENSE';
  amount: number;
  category: string;
  description: string;
}

export type Proposal =
  | { kind: 'import'; wallet: string; rows: ImportRow[] }
  | { kind: 'move'; from: string; to: string };

export interface SplitReply {
  /** The answer without the block. */
  text: string;
  proposal: Proposal | null;
  /** An `advisor.action.*` translation key when a block was there but could not be used. */
  error: string | null;
}

/** ponytail: one answer holds at most this many rows (each saves in turn); ask again for the rest of a longer statement. */
export const MAX_ROWS = 100;

// Models sometimes use single quotes or wrap the block in a code fence: both are accepted.
const FENCE_OPEN = /(?:```\w*\s*)?/.source;
const FENCE_CLOSE = /(?:\s*```)?/.source;
const NAME = /["']([^"']+)["']/.source;
const IMPORT = new RegExp(`${FENCE_OPEN}<import\\s+wallet=${NAME}\\s*>([\\s\\S]*?)<\\/import>${FENCE_CLOSE}`, 'i');
const MOVE = new RegExp(`${FENCE_OPEN}<move\\s+from=${NAME}\\s+to=${NAME}\\s*(?:\\/>|>\\s*<\\/move>)${FENCE_CLOSE}`, 'i');
const OPEN_IMPORT = new RegExp(`${FENCE_OPEN}<import\\b[\\s\\S]*$`, 'i');
const OPEN_MOVE = new RegExp(`${FENCE_OPEN}<move\\b[\\s\\S]*$`, 'i');

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function parseRow(line: string): ImportRow | null {
  const [date, type, amount, category, ...rest] = line.split('|').map((field) => field.trim());
  const description = rest.join(' | ').trim();
  if (!isRealDate(date ?? '') || (type !== 'INCOME' && type !== 'EXPENSE')) return null;
  if (!/^\d+$/.test(amount ?? '') || Number(amount) <= 0 || !Number.isSafeInteger(Number(amount))) return null;
  if (!category) return null;
  return { date, type, amount: Number(amount), category, description: description || category };
}

export function splitReply(reply: string): SplitReply {
  const importMatch = IMPORT.exec(reply);
  const moveMatch = MOVE.exec(reply);
  const text = reply.replace(IMPORT, '').replace(MOVE, '').trim();

  // An opening tag without its end means the answer was cut off.
  if (!importMatch && /<import\b/i.test(reply)) return { text: text.replace(OPEN_IMPORT, '').trim(), proposal: null, error: 'advisor.action.truncated' };
  if (!moveMatch && /<move\b/i.test(reply)) return { text: text.replace(OPEN_MOVE, '').trim(), proposal: null, error: 'advisor.action.invalid' };
  if (importMatch && moveMatch) return { text, proposal: null, error: 'advisor.action.invalid' };

  if (moveMatch) {
    const [from, to] = [moveMatch[1].trim(), moveMatch[2].trim()];
    if (from.toLowerCase() === to.toLowerCase()) return { text, proposal: null, error: 'advisor.action.invalid' };
    return { text, proposal: { kind: 'move', from, to }, error: null };
  }

  if (importMatch) {
    const lines = importMatch[2].split('\n').map((line) => line.trim()).filter(Boolean);
    const rows = lines.map(parseRow);
    if (rows.length === 0 || rows.length > MAX_ROWS || rows.some((row) => row === null)) {
      return { text, proposal: null, error: 'advisor.action.invalid' };
    }
    return { text, proposal: { kind: 'import', wallet: importMatch[1].trim(), rows: rows as ImportRow[] }, error: null };
  }

  return { text, proposal: null, error: null };
}

/** The one wallet with this name (case and spaces ignored); null when none or several match. */
export function resolveWallet(name: string, wallets: Wallet[]): Wallet | null {
  const key = name.trim().toLowerCase();
  const found = wallets.filter((wallet) => wallet.name.trim().toLowerCase() === key);
  return found.length === 1 ? found[0] : null;
}

/** How much a row changes its wallet's balance. */
export const balanceImpact = (row: { type: string; amount: number }) =>
  row.type === 'INCOME' ? row.amount : row.type === 'EXPENSE' ? -row.amount : 0;
