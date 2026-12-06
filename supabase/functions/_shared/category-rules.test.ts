import { describe, expect, it } from "bun:test";
import { readRules, rulesPrompt } from "./category-rules";

describe("readRules", () => {
  it("keeps order, drops junk and unknown categories, and cleans the text", () => {
    const rules = readRules(
      [
        { category: "Transport", pattern: "grab\ninject" },
        null,
        { category: "Other", pattern: "x" },
        { category: "Transport" },
        { category: "Kuliner", pattern: "a".repeat(500) },
      ],
      ["Transport", "Kuliner"],
    );
    expect(rules.map((r) => r.category)).toEqual(["Transport", "Kuliner"]);
    expect(rules[0].pattern).toBe("grab inject");
    expect(rules[1].pattern).toHaveLength(200);
  });

  it("returns nothing for a body that is not a list, and caps the count", () => {
    expect(readRules(undefined)).toEqual([]);
    expect(readRules({ category: "A", pattern: "b" })).toEqual([]);
    expect(readRules(Array.from({ length: 300 }, () => ({ category: "A", pattern: "b" })))).toHaveLength(100);
  });
});

describe("rulesPrompt", () => {
  it("is empty without rules", () => {
    expect(rulesPrompt([])).toBe("");
  });

  it("shows bare patterns as case-insensitive and keeps slash patterns, quoted as data", () => {
    const text = rulesPrompt([
      { category: 'Tr"ans', pattern: "grab" },
      { category: "Kuliner", pattern: "/Warung/s" },
    ]);
    expect(text).toContain('- "/grab/i" => "Tr\\"ans"');
    expect(text).toContain('- "/Warung/s" => "Kuliner"');
    expect(text).toContain("first match wins");
  });
});
