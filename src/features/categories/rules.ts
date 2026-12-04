// Category rules: a regex pattern per category, matched against a transaction's description.
// Pure (no network, no React) so imports, forms and tests share it. A bad pattern never throws:
// it is reported when saved and skipped when matching.

export interface CategoryRule {
  id: string;
  categoryId: string;
  /** Category name: transactions and inbox drafts store the name. */
  category: string;
  /** As typed: `GRAB|GOJEK` (case-insensitive) or `/GRAB|GOJEK/flags`. */
  pattern: string;
  /** Priority: the lowest position that matches wins. */
  position: number;
}

export const MAX_PATTERN_LENGTH = 200;
/** No `g` / `y`: they make a regex remember where the last match ended. */
const ALLOWED_FLAGS = /^[imsu]*$/;
const SLASH_FORM = /^\/(.+)\/([a-z]*)$/s;

export type PatternError = "empty" | "tooLong" | "flags" | "syntax" | "matchesEmpty";

export type CompiledPattern =
  | { ok: true; regex: RegExp }
  /** `detail` is the engine's own message for a "syntax" error. */
  | { ok: false; error: PatternError; detail?: string };

/** Turns what the user typed into a regex. Bare text matches ignoring case; `/x/flags` takes its flags as written. */
export function compilePattern(input: string): CompiledPattern {
  const text = input.trim();
  if (!text) return { ok: false, error: "empty" };
  if (text.length > MAX_PATTERN_LENGTH) return { ok: false, error: "tooLong" };
  const slash = SLASH_FORM.exec(text);
  const source = slash ? slash[1] : text;
  const flags = slash ? slash[2] || "i" : "i";
  if (!ALLOWED_FLAGS.test(flags) || new Set(flags).size !== flags.length) return { ok: false, error: "flags" };
  try {
    const regex = new RegExp(source, flags);
    // `a*` or `grab|` match any text, so every transaction would land in one category.
    if (regex.test("")) return { ok: false, error: "matchesEmpty" };
    return { ok: true, regex };
  } catch (err) {
    return { ok: false, error: "syntax", detail: err instanceof Error ? err.message : String(err) };
  }
}

export interface RuleMatcher {
  /** The rule that wins: the first one, by position, whose pattern matches. */
  first: (description: string) => CategoryRule | undefined;
  /** Every rule that matches, in priority order (the winner first). */
  all: (description: string) => CategoryRule[];
}

/** Compiles the rules once; rules whose pattern is invalid are left out. */
export function createMatcher(rules: CategoryRule[]): RuleMatcher {
  const compiled = [...rules]
    .sort((a, b) => a.position - b.position)
    .flatMap((rule) => {
      const result = compilePattern(rule.pattern);
      return result.ok ? [{ rule, regex: result.regex }] : [];
    });
  const all = (description: string) => compiled.filter(({ regex }) => regex.test(description)).map(({ rule }) => rule);
  return {
    all,
    first: (description) => compiled.find(({ regex }) => regex.test(description))?.rule,
  };
}

/** The category the rules pick for this description, or undefined when none matches. */
export const categoryFor = (matcher: RuleMatcher, description: string): string | undefined =>
  matcher.first(description)?.category;
