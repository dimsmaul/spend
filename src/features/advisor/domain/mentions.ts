export type MentionKind = 'transactions' | 'budgets' | 'wallets' | 'goals' | 'debts' | 'recurring' | 'rules' | 'inbox';

/** Every accepted word. The first of each list is the Indonesian one, the second the English one. */
const WORDS: Record<MentionKind, [string, string, ...string[]]> = {
  transactions: ['transaksi', 'transactions', 'transaction'],
  budgets: ['budget', 'budgets'],
  wallets: ['dompet', 'wallets', 'wallet'],
  goals: ['goals', 'goals', 'goal'],
  debts: ['utang', 'debts', 'debt'],
  recurring: ['rutin', 'recurring'],
  rules: ['aturan', 'rules', 'rule'],
  inbox: ['kotakmasuk', 'inbox'],
};

export const MENTION_KINDS = Object.keys(WORDS) as MentionKind[];

/** Data that is read per budget month. */
export const PERIOD_KINDS: MentionKind[] = ['transactions', 'budgets'];

export const mentionWord = (kind: MentionKind, locale: 'en' | 'id') =>
  WORDS[kind][locale === 'id' ? 0 : 1];

/** "@" at the start or after a space, so an email address is not a mention. */
const MENTION = /(?:^|\s)@([a-z]+)/gi;

/** The kinds mentioned in the text, each once, in a fixed order. */
export function findMentions(text: string): MentionKind[] {
  const words = new Set([...text.matchAll(MENTION)].map((match) => match[1].toLowerCase()));
  return MENTION_KINDS.filter((kind) => WORDS[kind].some((word) => words.has(word)));
}

/** While the text ends in a half-typed mention: the kinds it could become. Otherwise none. */
export function suggestMentions(text: string, locale: 'en' | 'id'): MentionKind[] {
  const typed = text.match(/(?:^|\s)@([a-z]*)$/i)?.[1].toLowerCase();
  if (typed === undefined) return [];
  return MENTION_KINDS.filter(
    (kind) =>
      WORDS[kind].some((word) => word.startsWith(typed)) && mentionWord(kind, locale) !== typed,
  );
}

export const completeMention = (text: string, kind: MentionKind, locale: 'en' | 'id') =>
  text.replace(/@[a-z]*$/i, `@${mentionWord(kind, locale)} `);
