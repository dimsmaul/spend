import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as categoriesApi from "@/features/categories/query/categories";
import * as txApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as advisorApi from "../query/advisor";
import * as askApi from "../query/ask-advisor";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

test("an import proposal saves nothing until confirmed, then adds each row to the named wallet", async () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  const store: any[] = [];
  spyOn(advisorApi, "fetchAdvisorMessages").mockImplementation(async () => [...store]);
  const saved = spyOn(advisorApi, "saveAdvisorMessage").mockImplementation(async (m) => {
    const message = { id: crypto.randomUUID(), role: m.role, text: m.text, created_at: new Date().toISOString() };
    store.push(message);
    return message;
  });
  spyOn(askApi, "loadContextData").mockResolvedValue({});
  spyOn(askApi, "askAdvisor").mockResolvedValue(
    `Adding 2 rows.\n<import wallet="bca">\n2026-11-02 | EXPENSE | 50000 | Food | Lunch\n2026-11-03 | INCOME | 100000 | Salary | Pay\n</import>`,
  );
  spyOn(walletsApi, "fetchWallets").mockResolvedValue([
    { id: "w1", name: "BCA", type: "BANK", balance: 1000, currency: "IDR" },
  ]);
  spyOn(txApi, "fetchTransactions").mockResolvedValue([]);
  spyOn(categoriesApi, "fetchCategories").mockResolvedValue([{ id: "c1", name: "Food" }] as any);
  const created = spyOn(txApi, "createTransaction").mockResolvedValue({} as any);

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  act(() => {
    fireEvent.change(box, { target: { value: "import this @wallets" } });
  });
  await act(async () => {
    fireEvent.keyDown(box, { key: "Enter" });
  });

  await waitFor(() => expect(screen.getByText("Add 2 transactions to BCA:")).toBeDefined());
  // The block is shown as a card, not saved as chat text.
  expect(saved.mock.calls.map(([m]) => m.text)).toEqual(["import this @wallets", "Adding 2 rows."]);
  expect(created).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByText(/so no budget will count them: Salary./)).toBeDefined());

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  });
  await waitFor(() => expect(screen.queryByText("Add 2 transactions to BCA:")).toBeNull());
  expect(created.mock.calls.map(([tx]) => [tx.wallet_id, tx.type, tx.amount])).toEqual([
    ["w1", "EXPENSE", 50000],
    ["w1", "INCOME", 100000],
  ]);
  expect(saved.mock.calls.at(-1)?.[0].text).toBe("Added 2 transactions to BCA.");
});
