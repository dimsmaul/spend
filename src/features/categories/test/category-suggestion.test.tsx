import { describe, it, expect, afterEach, beforeEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { fakeSupabase } from "@/test/fakeSupabase";
import { useCategorySuggestion } from "../hooks/use-category-suggestion";

afterEach(() => cleanup());
beforeEach(() => {
  fakeSupabase.tables.categories.push(
    { id: "c-t", name: "Transport" },
    { id: "c-k", name: "Kuliner" },
    { id: "c-b", name: "Belanja" },
  );
  fakeSupabase.tables.category_rules.push(
    { id: "r1", category_id: "c-t", pattern: "gojek|grab", position: 1 },
    { id: "r2", category_id: "c-k", pattern: "warung|grabfood", position: 2 },
  );
});

function Harness() {
  const form = useForm({ defaultValues: { description: "", category: "Kuliner" } });
  useCategorySuggestion(form);
  return (
    <form>
      <button type="button" onClick={() => form.reset({ ...form.getValues(), description: "" })}>reset</button>
      <Controller name="description" control={form.control} render={({ field }) => <input aria-label="description" {...field} />} />
      <Controller
        name="category"
        control={form.control}
        render={({ field }) => (
          <select aria-label="category" value={field.value} onChange={(e) => field.onChange(e.target.value)}>
            {["Kuliner", "Transport", "Belanja"].map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      />
    </form>
  );
}

async function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={qc}><Harness /></QueryClientProvider>);
  // the rules arrive after the first render
  await waitFor(() => expect(qc.getQueryData(["category-rules"])).toBeDefined());
  return {
    type: (value: string) => fireEvent.change(screen.getByLabelText("description"), { target: { value } }),
    reset: () => fireEvent.click(screen.getByText("reset")),
    pick: (value: string) => fireEvent.change(screen.getByLabelText("category"), { target: { value } }),
    category: () => (screen.getByLabelText("category") as HTMLSelectElement).value,
  };
}

describe("category suggestion while typing a description", () => {
  it("suggests the category of the first matching rule", async () => {
    const f = await setup();
    f.type("QR GRABFOOD ayam");
    await waitFor(() => expect(f.category()).toBe("Transport")); // rule 1 beats rule 2
  });

  it("goes back to the default when the description stops matching", async () => {
    const f = await setup();
    f.type("Warung Bu Tini");
    expect(f.category()).toBe("Kuliner");
    f.type("gojek");
    await waitFor(() => expect(f.category()).toBe("Transport"));
    f.type("xx");
    await waitFor(() => expect(f.category()).toBe("Kuliner"));
  });

  it("never overrides a category the user picked, even the default one", async () => {
    const f = await setup();
    f.pick("Belanja");
    f.type("gojek ride");
    expect(f.category()).toBe("Belanja");

    cleanup();
    const g = await setup();
    g.pick("Kuliner"); // same as the default: still a choice
    g.type("gojek ride");
    expect(g.category()).toBe("Kuliner");
  });

  it("starts fresh once the description is cleared", async () => {
    const f = await setup();
    f.pick("Belanja");
    f.type("gojek");
    f.type("");
    f.type("grab");
    await waitFor(() => expect(f.category()).toBe("Transport"));
  });

  it("suggests again for the next entry after the form was reset (a saved transaction)", async () => {
    const f = await setup();
    f.pick("Belanja");
    f.type("warung");
    f.reset();
    f.pick("Belanja"); // category stays after a save, as in the real form
    f.reset();
    f.type("gojek");
    await waitFor(() => expect(f.category()).toBe("Transport"));
  });

  it("leaves the category alone when nothing matches", async () => {
    const f = await setup();
    f.type("something else");
    expect(f.category()).toBe("Kuliner");
  });
});
