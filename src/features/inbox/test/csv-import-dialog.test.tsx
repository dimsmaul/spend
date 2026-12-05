import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as walletQueries from "@/features/wallets/query/queries";
import { fakeSupabase } from "@/test/fakeSupabase";
import { I18nProvider } from "@/i18n";
import * as inboxQueries from "../query/queries";
import { InboxPage } from "../index";

const WALLET = { id: "11111111-1111-1111-1111-111111111111", name: "BCA Contoh", currency: "IDR", balance: 0 };

function setWallets(wallets: unknown[]) {
  const ok = (data: unknown) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  spyOn(walletQueries, "useWallets").mockReturnValue(ok(wallets));
  spyOn(inboxQueries, "useInbox").mockReturnValue(ok([]));
}

async function upload(text: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider initialLocale="en">
        <MemoryRouter>
          <InboxPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getAllByText("Import Bank Statement")[0]);
  await waitFor(() => expect(document.querySelector('input[type="file"]')).toBeTruthy());
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([text], "synthetic.csv", { type: "text/csv" })] } });
  const status = await screen.findByRole("status");
  return status.textContent ?? "";
}

beforeEach(() => setWallets([WALLET]));
afterEach(cleanup);

test("a statement is imported whole and the result is counted", async () => {
  const csv =
    "Tanggal;Keterangan;Jumlah;\n01/11/2026;Warung Sintetis;25.000;DB\n01/11/2026;;7.500;DB\n02/11/2026;Gaji Contoh;100.000;CR\nx;y;z;\n";
  expect(await upload(csv)).toBe(
    "Added 2 drafts to the inbox. Skipped 0 already imported, 1 incoming and 1 unreadable rows.",
  );
  expect(fakeSupabase.tables.transaction_inbox.map((d) => [d.description, d.wallet_id])).toEqual([
    ["Warung Sintetis", WALLET.id],
    // A blank description is named after the wallet and the row's place in the file, as on mobile.
    ["BCA Contoh statement #2", WALLET.id],
  ]);
});

test("a file without a header row says so", async () => {
  expect(await upload("just some text\nmore text\n")).toContain("No header row");
  expect(fakeSupabase.tables.transaction_inbox).toHaveLength(0);
});

test("without a wallet nothing is imported", async () => {
  setWallets([]);
  expect(await upload("Tanggal;Jumlah\n01/11/2026;5.000\n")).toBe("Choose the wallet these transactions belong to.");
  expect(fakeSupabase.tables.transaction_inbox).toHaveLength(0);
});
