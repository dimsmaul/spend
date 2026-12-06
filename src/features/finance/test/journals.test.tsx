import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import React from "react";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { configureServices } from "@/lib/services";
import { JournalsPage } from "@/features/finance";
import { lineTotals, lineValid } from "../journal-math";
import {
  ACCOUNTS,
  READ_ONLY_PERMS,
  click,
  json,
  mockApi,
  pickOption,
  renderWithProviders,
  setupFinanceWorld,
  type,
} from "./harness";

const entry = (id: string, over: Record<string, unknown> = {}) => ({
  id, number: null, date: "2026-03-01", memo: `memo ${id}`, status: "DRAFT", source_type: "MANUAL", ...over,
});
const LINES = [
  { id: "l1", account_id: "a1", debit: 100, credit: 0, memo: null, account: { id: "a1", code: "1-1100", name: "Kas" } },
  { id: "l2", account_id: "a2", debit: 0, credit: 100, memo: null, account: { id: "a2", code: "4-1000", name: "Pendapatan Usaha" } },
];
const ENTRIES = [
  entry("j1"),
  entry("j2", { number: "JV-2026-0001", status: "POSTED" }),
  entry("j3", { number: "INV-2026-0001", status: "POSTED", source_type: "INVOICE" }),
];

const api = (extra: Record<string, (b: any, q: URLSearchParams) => unknown> = {}, perms?: string[]) =>
  mockApi(
    {
      "GET /journals": () => ({ items: ENTRIES, total: 45 }),
      "GET /accounts": () => ({ items: ACCOUNTS, total: 3 }),
      "GET /journals/j1": () => ({ ...ENTRIES[0], lines: LINES }),
      "GET /journals/j2": () => ({ ...ENTRIES[1], lines: LINES }),
      "GET /journals/j3": () => ({ ...ENTRIES[2], lines: LINES }),
      ...extra,
    },
    perms,
  );

beforeEach(() => {
  setupFinanceWorld();
  (globalThis as any).confirm = () => true;
});
afterEach(() => {
  cleanup();
  configureServices({ tenant: "", finance: "" });
});

describe("journal maths", () => {
  it("totals in cents and checks lines", () => {
    const l = (debit: string, credit: string) => ({ account_id: "a", debit, credit, memo: "" });
    expect(lineTotals([l("0.1", ""), l("0.2", ""), l("", "0.3")]).balanced).toBe(true);
    expect(lineTotals([l("100", ""), l("", "90")]).balanced).toBe(false);
    expect(lineTotals([l("", ""), l("", "")]).balanced).toBe(false);
    expect(lineValid(l("5", ""))).toBe(true);
    expect(lineValid(l("5", "5"))).toBe(false);
    expect(lineValid(l("", ""))).toBe(false);
    expect(lineValid({ ...l("5", ""), account_id: "" })).toBe(false);
  });
});

describe("journal list", () => {
  it("filters and pages through the service", async () => {
    const calls = api();
    renderWithProviders(<JournalsPage />);
    await screen.findByTestId("journal-j1");
    type(screen.getByLabelText("From"), "2026-01-01");
    await waitFor(() => expect(calls.some((c) => c.query.get("from") === "2026-01-01")).toBe(true));
    click(screen.getByRole("combobox", { name: "Status" }));
    pickOption(await screen.findByRole("option", { name: "Posted" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("status") === "POSTED")).toBe(true));
    click(await screen.findByText("2", { selector: "[data-slot=pagination-link]" }));
    await waitFor(() => expect(calls.some((c) => c.query.get("page") === "2")).toBe(true));
    expect(calls.every((c) => c.key !== "GET /journals" || c.query.get("page_size") === "20")).toBe(true);
  });
});

describe("journal editor", () => {
  const pickAccount = async (label: string, option: string) => {
    click(screen.getByRole("combobox", { name: label }));
    pickOption(await screen.findByRole("option", { name: option }));
  };

  it("shows live totals and the balanced state, then creates the draft", async () => {
    const calls = api({ "POST /journals": (b) => json({ ...entry("j9"), lines: b.lines }, 201) });
    renderWithProviders(<JournalsPage />);
    // enabled once the accounts have loaded
    await waitFor(() => expect((screen.getByRole("button", { name: "New journal" }) as HTMLButtonElement).disabled).toBe(false));
    click(screen.getByRole("button", { name: "New journal" }));
    await screen.findByTestId("journal-lines");

    await pickAccount("Account 1", "1-1100 Kas");
    await pickAccount("Account 2", "4-1000 Pendapatan Usaha");
    type(screen.getByLabelText("Debit 1"), "100");
    expect(screen.getByTestId("total-debit").textContent).toContain("100");
    expect(screen.getByTestId("balanced-state").dataset.balanced).toBe("false");
    expect(screen.getByTestId("balanced-state").textContent).toContain("Not balanced");

    type(screen.getByLabelText("Credit 2"), "100");
    expect(screen.getByTestId("total-credit").textContent).toContain("100");
    expect(screen.getByTestId("balanced-state").dataset.balanced).toBe("true");
    expect(screen.getByTestId("balanced-state").textContent).toContain("Balanced");

    click(screen.getByRole("button", { name: "Add line" }));
    expect(screen.getByTestId("journal-line-2")).toBeTruthy();
    // the empty third line is invalid, so saving is blocked
    expect((screen.getByRole("button", { name: "Save draft" }) as HTMLButtonElement).disabled).toBe(true);
    click(screen.getByRole("button", { name: "Remove line 3" }));

    click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /journals")).toBe(true));
    const body = calls.find((c) => c.key === "POST /journals")!.body;
    expect(body.lines).toEqual([
      { account_id: "a1", debit: 100, credit: 0, memo: null },
      { account_id: "a2", debit: 0, credit: 100, memo: null },
    ]);
  });
});

describe("journal detail", () => {
  it("posts a draft", async () => {
    const calls = api({ "POST /journals/j1/post": () => ({ ...ENTRIES[0], status: "POSTED", lines: LINES }) });
    renderWithProviders(<JournalsPage />);
    click(await screen.findByRole("button", { name: "Draft" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("1-1100 Kas");
    click(within(dialog).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /journals/j1/post")).toBe(true));
  });

  it("asks for a date before voiding", async () => {
    const calls = api({ "POST /journals/j2/void": () => ({ id: "j2", status: "VOID", reversal_id: "j10" }) });
    renderWithProviders(<JournalsPage />);
    click(await screen.findByRole("button", { name: "JV-2026-0001" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("1-1100 Kas");
    expect(within(dialog).queryByLabelText("Void date")).toBeNull();
    click(within(dialog).getByRole("button", { name: "Void" }));
    type(await within(dialog).findByLabelText("Void date"), "2026-04-15");
    expect(calls.some((c) => c.key === "POST /journals/j2/void")).toBe(false);
    click(within(dialog).getByRole("button", { name: "Void journal" }));
    await waitFor(() => expect(calls.some((c) => c.key === "POST /journals/j2/void")).toBe(true));
    expect(calls.find((c) => c.key === "POST /journals/j2/void")!.body).toEqual({ date: "2026-04-15" });
  });

  it("shows entries from documents read-only", async () => {
    api();
    renderWithProviders(<JournalsPage />);
    click(await screen.findByRole("button", { name: "INV-2026-0001" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("1-1100 Kas");
    expect(within(dialog).getByText(/made by a document/)).toBeTruthy();
    for (const name of ["Post", "Void", "Edit", "Delete"]) expect(within(dialog).queryByRole("button", { name })).toBeNull();
  });

  it("translates a posting error", async () => {
    api({ "POST /journals/j1/post": () => json({ error: "period_closed" }, 409) });
    renderWithProviders(<JournalsPage />);
    click(await screen.findByRole("button", { name: "Draft" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("1-1100 Kas");
    click(within(dialog).getByRole("button", { name: "Post" }));
    expect(await within(dialog).findByText("No open fiscal year covers this date.")).toBeTruthy();
  });

  it("hides manage actions without the manage permission", async () => {
    api({}, READ_ONLY_PERMS);
    renderWithProviders(<JournalsPage />);
    expect(await screen.findByTestId("journal-j1")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New journal" })).toBeNull();
    click(screen.getByRole("button", { name: "Draft" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("1-1100 Kas");
    for (const name of ["Post", "Edit", "Delete"]) expect(within(dialog).queryByRole("button", { name })).toBeNull();
  });
});
