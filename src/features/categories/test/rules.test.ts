import { describe, expect, it } from "bun:test";
import { categoryFor, compilePattern, createMatcher, MAX_PATTERN_LENGTH, type CategoryRule } from "../rules";

const rule = (position: number, category: string, pattern: string): CategoryRule => ({
  id: `r${position}`,
  categoryId: `c-${category}`,
  category,
  pattern,
  position,
});

describe("compilePattern", () => {
  it("matches ignoring case by default", () => {
    const result = compilePattern("kopi|teh");
    expect(result.ok && result.regex.test("Warung KOPI Senja")).toBe(true);
  });

  it("reads the /pattern/flags form and defaults it to case-insensitive", () => {
    const plain = compilePattern("/ojek|taksi/");
    expect(plain.ok && plain.regex.flags).toBe("i");
    const strict = compilePattern("/Ojek/s");
    expect(strict.ok && strict.regex.test("ojek")).toBe(false);
    expect(strict.ok && strict.regex.test("Ojek")).toBe(true);
  });

  it("keeps a pattern that merely contains slashes as plain text", () => {
    const result = compilePattern("a/b");
    expect(result.ok && result.regex.test("A/B")).toBe(true);
  });

  it("refuses an empty pattern", () => {
    expect(compilePattern("   ")).toEqual({ ok: false, error: "empty" });
  });

  it("refuses a pattern that is too long", () => {
    expect(compilePattern("a".repeat(MAX_PATTERN_LENGTH + 1))).toEqual({ ok: false, error: "tooLong" });
  });

  it("refuses broken syntax with the engine's message, without throwing", () => {
    const result = compilePattern("(unclosed");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("syntax");
      expect(result.detail).toBeTruthy();
    }
    expect(compilePattern("[a-").ok).toBe(false);
    expect(compilePattern("*start").ok).toBe(false);
    expect(compilePattern("/(?<n>a)(?<n>b)/").ok).toBe(false);
  });

  it("refuses a pattern that matches empty text, which would catch every transaction", () => {
    for (const pattern of ["grab|", "a*", "(?:)", "/x?/i", "^"]) {
      expect(compilePattern(pattern)).toEqual({ ok: false, error: "matchesEmpty" });
    }
    expect(compilePattern("^grab").ok).toBe(true);
  });

  it("refuses unknown, stateful or repeated flags", () => {
    for (const pattern of ["/x/g", "/x/y", "/x/z", "/x/ii"]) {
      expect(compilePattern(pattern)).toEqual({ ok: false, error: "flags" });
    }
  });
});

describe("createMatcher", () => {
  const rules = [
    rule(3, "Lainnya", "bayar"),
    rule(1, "Transport", "/gojek|grab/i"),
    rule(2, "Kuliner", "grabfood|warung"),
  ];
  const matcher = createMatcher(rules);

  it("picks the category of the first matching rule", () => {
    expect(categoryFor(matcher, "QR WARUNG MAKAN BAHAGIA")).toBe("Kuliner");
    expect(categoryFor(matcher, "gojek ride")).toBe("Transport");
  });

  it("returns nothing when no rule matches", () => {
    expect(categoryFor(matcher, "TRSF E-BANKING CR")).toBeUndefined();
    expect(matcher.first("")).toBeUndefined();
  });

  it("lets the lowest position win when several rules match, whatever the array order", () => {
    // matches Transport (1), Kuliner (2) and Lainnya (3)
    const text = "GRABFOOD bayar";
    expect(categoryFor(matcher, text)).toBe("Transport");
    expect(matcher.all(text).map((r) => r.category)).toEqual(["Transport", "Kuliner", "Lainnya"]);
  });

  it("skips a rule with an invalid pattern and still uses the others", () => {
    const withBroken = createMatcher([rule(1, "Transport", "(broken"), rule(2, "Kuliner", "warung")]);
    expect(categoryFor(withBroken, "warung (broken")).toBe("Kuliner");
  });

  it("gives the same answer on repeated calls (no regex state carried over)", () => {
    for (let i = 0; i < 3; i++) expect(categoryFor(matcher, "GRAB car")).toBe("Transport");
  });

  it("handles an empty rule list", () => {
    expect(createMatcher([]).first("anything")).toBeUndefined();
  });
});
