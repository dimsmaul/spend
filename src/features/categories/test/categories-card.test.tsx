import { afterEach, describe, expect, it } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { fakeSupabase } from "@/test/fakeSupabase";
import { deleteCategoryAndRecalc, renameCategoryAndRecalc } from "@/features/budgets/query/budgets";
import { checkCategoryName } from "../query/categories";
import { CategoriesCard } from "../index";

const realConfirm = globalThis.confirm;
afterEach(() => {
  globalThis.confirm = realConfirm;
  cleanup();
});

function seed() {
  const t = fakeSupabase.tables;
  t.categories.push({ id: "c-food", name: "Kuliner" }, { id: "c-other", name: "Lainnya" }, { id: "c-fun", name: "Hiburan" });
  t.recurring_rules.push({ id: "r-syn", category: "Kuliner", description: "Synthetic lunch plan", amount: 1, type: "EXPENSE" });
  t.transaction_inbox.push({ id: "i1", category: "Kuliner", description: "Synthetic draft", amount: 1, status: "PENDING" });
  t.budgets.push({ id: "b1", category: "Kuliner", target_amount: 1000000, spent_amount: 0, period: "2026-11", color: null });
  t.budget_categories.push({ budget_id: "b1", category_id: "c-food" });
}

describe("checkCategoryName", () => {
  const list = [{ id: "a", name: "Kuliner" }];
  it("trims, and refuses empty, long and taken names (case-insensitive)", () => {
    expect(checkCategoryName("  Makan  ", list)).toBe("Makan");
    expect(() => checkCategoryName("  ", list)).toThrow("categories.errors.required");
    expect(() => checkCategoryName("x".repeat(51), list)).toThrow("categories.errors.tooLong");
    expect(() => checkCategoryName("kuliner", list)).toThrow("categories.errors.exists");
    expect(checkCategoryName("KULINER", list, "a")).toBe("KULINER");
  });
});

describe("renameCategoryAndRecalc", () => {
  it("rewrites every record that uses the old name, then the category", async () => {
    seed();
    await renameCategoryAndRecalc("c-food", "Makan");
    const t = fakeSupabase.tables;
    expect(t.categories.find((c) => c.id === "c-food")!.name).toBe("Makan");
    expect(t.transactions.find((x) => x.id === "1")!.category).toBe("Makan");
    expect(t.recurring_rules.find((x) => x.id === "r-syn")!.category).toBe("Makan");
    expect(t.transaction_inbox.find((x) => x.id === "i1")!.category).toBe("Makan");
    // Other categories are untouched, and the budget still counts the renamed spending.
    expect(t.transactions.find((x) => x.id === "4")!.category).toBe("Transport");
    expect(Number(t.budgets.find((b) => b.id === "b1")!.spent_amount)).toBe(65000);
  });

  it("refuses the fallback category and a taken name without changing anything", async () => {
    seed();
    await expect(renameCategoryAndRecalc("c-other", "Misc")).rejects.toThrow("categories.errors.locked");
    await expect(renameCategoryAndRecalc("c-food", "hiburan")).rejects.toThrow("categories.errors.exists");
    expect(fakeSupabase.tables.transactions.find((x) => x.id === "1")!.category).toBe("Kuliner");
  });

  it("the fallback category cannot be deleted from any screen", async () => {
    seed();
    await expect(deleteCategoryAndRecalc("c-other")).rejects.toThrow("categories.errors.locked");
    expect(fakeSupabase.tables.categories.some((c) => c.id === "c-other")).toBe(true);
  });
});

describe("CategoriesCard", () => {
  function renderCard() {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <I18nProvider initialLocale="en">
          <CategoriesCard />
        </I18nProvider>
      </QueryClientProvider>,
    );
  }

  // Checked as booleans: a failing getByText retry prints the whole DOM, which is slow here.
  const shown = (text: string) => !!screen.queryByText(text);
  it("locks Lainnya, renames inline and deletes after asking", async () => {
    seed();
    globalThis.confirm = () => true;
    renderCard();
    await waitFor(() => expect(shown("Hiburan")).toBe(true));
    expect(screen.queryByRole("button", { name: "Rename Lainnya" })).toBeNull();
    expect(screen.getByLabelText("Locked")).toBeDefined();

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Rename Kuliner" }));
    });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Makan" } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await waitFor(() => expect(shown("Makan")).toBe(true));
    expect(fakeSupabase.tables.transactions.find((x) => x.id === "1")!.category).toBe("Makan");

    fireEvent.click(screen.getByRole("button", { name: "Delete Hiburan" }));
    await waitFor(() => expect(shown("Hiburan")).toBe(false));
  });

  it("adds a category and refuses a duplicate", async () => {
    seed();
    renderCard();
    await waitFor(() => expect(shown("Hiburan")).toBe(true));
    const input = screen.getByLabelText("New category");

    fireEvent.change(input, { target: { value: "hiburan" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("A category with that name already exists.");

    fireEvent.change(input, { target: { value: "Synthetic Hobby" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    });
    await waitFor(() => expect(shown("Synthetic Hobby")).toBe(true));
  });
});
