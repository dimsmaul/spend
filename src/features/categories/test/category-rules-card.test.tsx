import { describe, it, expect, afterEach, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { fakeSupabase } from "@/test/fakeSupabase";
import { CategoryRulesCard } from "../components/category-rules-card";
import { fetchCategoryRules } from "../query/rules";

afterEach(() => cleanup());
beforeEach(() => {
  fakeSupabase.tables.categories.push({ id: "c-t", name: "Transport" }, { id: "c-k", name: "Kuliner" });
});

function renderCard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale="en">
        <CategoryRulesCard />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const rows = () => screen.queryAllByTestId("category-rule").map((li) => li.textContent);

async function pickCategory(name: string) {
  fireEvent.click(await screen.findByLabelText("Category"));
  fireEvent.keyDown(await screen.findByRole("option", { name }), { key: "Enter" }); // a click does not select in happy-dom
}

async function addRule(category: string, pattern: string) {
  await pickCategory(category);
  fireEvent.change(screen.getByLabelText("Pattern"), { target: { value: pattern } });
  fireEvent.click(screen.getByRole("button", { name: "Add rule" }));
}

describe("CategoryRulesCard", () => {
  it("adds rules in order and saves what was typed", async () => {
    renderCard();
    await addRule("Transport", "GOJEK|GRAB");
    await waitFor(() => expect(rows()).toHaveLength(1));
    await addRule("Kuliner", "/warung/s");
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[0]).toContain("GOJEK|GRAB");
    expect(rows()[1]).toContain("/warung/s");
    expect((await fetchCategoryRules()).map((r) => [r.category, r.pattern, r.position])).toEqual([
      ["Transport", "GOJEK|GRAB", 1],
      ["Kuliner", "/warung/s", 2],
    ]);
  });

  it("refuses an invalid pattern with a clear message and saves nothing", async () => {
    renderCard();
    await pickCategory("Transport");
    fireEvent.change(screen.getByLabelText("Pattern"), { target: { value: "(unclosed" } });
    expect((await screen.findByRole("alert")).textContent).toContain("This is not a valid pattern");
    expect((screen.getByRole("button", { name: "Add rule" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Pattern"), { target: { value: "/x/g" } });
    expect((await screen.findByRole("alert")).textContent).toContain("Flags can only be");
    expect(fakeSupabase.tables.category_rules).toHaveLength(0);
  });

  it("shows which rule wins in the test box, and what the pattern being typed does", async () => {
    fakeSupabase.tables.category_rules.push(
      { id: "r1", category_id: "c-t", pattern: "gojek", position: 1 },
      { id: "r2", category_id: "c-k", pattern: "gojek|warung", position: 2 },
    );
    renderCard();
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.change(screen.getByLabelText("Test a description"), { target: { value: "QR GOJEK RIDE" } });
    const result = await screen.findByTestId("category-rule-test");
    expect(result.textContent).toContain("Rule 1 wins: Transport.");
    expect(result.textContent).toContain("Also matches: 2 (Kuliner).");
    fireEvent.change(screen.getByLabelText("Pattern"), { target: { value: "ride$" } });
    expect(result.textContent).toContain("The pattern above matches this text.");
    fireEvent.change(screen.getByLabelText("Test a description"), { target: { value: "ride on" } });
    expect(screen.getByTestId("category-rule-test").textContent).toContain("does not match");
    expect(screen.getByTestId("category-rule-test").textContent).toContain("No rule matches.");
  });

  it("moves a rule up to change priority, edits a rule and deletes one", async () => {
    fakeSupabase.tables.category_rules.push(
      { id: "r1", category_id: "c-t", pattern: "aaa", position: 1 },
      { id: "r2", category_id: "c-k", pattern: "bbb", position: 2 },
    );
    renderCard();
    await waitFor(() => expect(rows()).toHaveLength(2));

    fireEvent.click(screen.getByRole("button", { name: "Move rule bbb up" }));
    await waitFor(() => expect(rows()[0]).toContain("bbb"));
    expect((await fetchCategoryRules()).map((r) => [r.pattern, r.position])).toEqual([["bbb", 1], ["aaa", 2]]);

    fireEvent.click(screen.getByRole("button", { name: "Edit rule aaa" }));
    fireEvent.change(screen.getByLabelText("Pattern"), { target: { value: "ccc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save rule" }));
    await waitFor(() => expect(rows()[1]).toContain("ccc"));

    fireEvent.click(within(screen.getAllByTestId("category-rule")[0]).getByRole("button", { name: "Delete rule bbb" }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(fakeSupabase.tables.category_rules.map((r) => r.pattern)).toEqual(["ccc"]);
  });
});
