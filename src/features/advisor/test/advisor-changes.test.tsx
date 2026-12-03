import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as categoriesApi from "@/features/categories/query/categories";
import * as txApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import type { Wallet } from "@/types";
import { buildContext, type RefMap } from "../domain/context";
import * as advisorApi from "../query/advisor";
import * as askApi from "../query/ask-advisor";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

const bca = { id: "w1", name: "BCA", type: "BANK", balance: 1000, currency: "IDR" } as Wallet;

/** The ref the app gives the BCA wallet, worked out the same way the app does. */
function bcaRef() {
  const refs: RefMap = new Map();
  const period = { label: "2026-12", start: "2026-12-01", end: "2026-12-31" };
  buildContext(["wallets"], { wallets: [bca] }, period, "2026-12-01", refs);
  return [...refs.keys()][0];
}

function setup(reply: string) {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  const store: any[] = [];
  spyOn(advisorApi, "fetchAdvisorMessages").mockImplementation(async () => [...store]);
  const saved = spyOn(advisorApi, "saveAdvisorMessage").mockImplementation(async (m) => {
    const message = { id: crypto.randomUUID(), role: m.role, text: m.text, created_at: new Date().toISOString() };
    store.push(message);
    return message;
  });
  spyOn(askApi, "loadContextData").mockResolvedValue({ wallets: [bca] });
  const asked = spyOn(askApi, "askAdvisor").mockResolvedValue(reply);
  spyOn(walletsApi, "fetchWallets").mockResolvedValue([bca]);
  spyOn(categoriesApi, "fetchCategories").mockResolvedValue([{ id: "c1", name: "Food" }]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { saved, asked };
}

async function ask(text: string) {
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  act(() => {
    fireEvent.change(box, { target: { value: text } });
  });
  await act(async () => {
    fireEvent.keyDown(box, { key: "Enter" });
  });
  return box;
}

const addLunch = `{"op":"add","kind":"transaction","date":"2026-12-01","type":"EXPENSE","amount":5000,"category":"Food","description":"Lunch","wallet":"BCA"}`;

test("adds run once as soon as the answer arrives; a delete waits for Confirm", async () => {
  const ref = bcaRef();
  const { saved } = setup(`Adding lunch and removing BCA.\n<changes>\n${addLunch}\n{"op":"delete","ref":"${ref}"}\n</changes>`);
  const created = spyOn(txApi, "createTransaction").mockResolvedValue({} as any);
  const deleted = spyOn(walletsApi, "deleteWallet").mockResolvedValue();

  await ask("add lunch and delete BCA @wallets");

  await waitFor(() => expect(screen.getByText("wallet BCA")).toBeDefined());
  expect(created).toHaveBeenCalledTimes(1);
  expect(created.mock.calls[0][0]).toMatchObject({ wallet_id: "w1", amount: 5000, category: "Food" });
  expect(deleted).not.toHaveBeenCalled();
  expect(saved.mock.calls.map(([m]) => m.text)).toContain('✓ New transaction "Lunch" on 2026-12-01: -Rp 5,000, Food, BCA');

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  });
  await waitFor(() => expect(deleted).toHaveBeenCalledWith("w1"));
  expect(created).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toBe("✓ Remove wallet BCA"));
});

test("a change that fails is reported in the chat, and the question does not come back to be sent twice", async () => {
  const { saved, asked } = setup(`Adding lunch.\n<changes>\n${addLunch}\n</changes>`);
  spyOn(txApi, "createTransaction").mockRejectedValue(new Error("db down"));

  const box = await ask("add lunch @wallets");

  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toStartWith("✗ New transaction"));
  expect(saved.mock.calls.at(-1)?.[0].text).toContain("not done: db down");
  expect(box.value).toBe("");
  expect(asked).toHaveBeenCalledTimes(1);
});
