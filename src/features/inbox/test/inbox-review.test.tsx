import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { fakeSupabase } from "@/test/fakeSupabase";
import type { Wallet } from "@/types";
import { createInboxItem, fetchInbox } from "../query/inbox";
import { InboxReviewDialog } from "../components/inbox-review-dialog";
import type { InboxItem } from "../types";

const BCA = "11111111-1111-1111-1111-111111111111";
const PHOTO = "2026-12-01/00000000-0000-4000-8000-000000000000.jpg";

const realConfirm = globalThis.confirm;
afterEach(() => {
  globalThis.confirm = realConfirm;
  cleanup();
  mock.restore();
});

function renderDialog(item: InboxItem, onClose = () => {}) {
  const wallets = fakeSupabase.tables.wallets as unknown as Wallet[];
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider initialLocale="en">
        <InboxReviewDialog item={item} wallets={wallets} onClose={onClose} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

test("a bot draft carries its photo path and guessed-date flag", async () => {
  await createInboxItem({
    source: "RECEIPT",
    description: "Synthetic Mart",
    amount: 12000,
    raw_data: { photo: PHOTO, date_guessed: true },
  });
  await createInboxItem({ source: "MANUAL", description: "Plain draft", amount: 1000 });
  const [bot, plain] = await fetchInbox().then((items) =>
    ["Synthetic Mart", "Plain draft"].map((d) => items.find((i) => i.description === d)!),
  );
  expect(bot.photo).toBe(PHOTO);
  expect(bot.date_guessed).toBe(true);
  expect(plain.photo).toBeNull();
  expect(plain.date_guessed).toBe(false);
});

test("shows the receipt photo through a signed link and warns about a guessed date", async () => {
  const calls: any[] = [];
  spyOn(globalThis, "fetch").mockImplementation((async (_url: unknown, init: any) => {
    calls.push(JSON.parse(init.body));
    return Response.json({ url: "https://example.test/signed/receipt.jpg" });
  }) as any);
  const item = await createInboxItem({
    source: "RECEIPT",
    description: "Synthetic Mart",
    amount: 12000,
    wallet_id: BCA,
    raw_data: { photo: PHOTO, date_guessed: true },
  });
  renderDialog((await fetchInbox()).find((i) => i.id === item.id)!);

  const img = (await screen.findByRole("img", { name: "Receipt photo" })) as HTMLImageElement;
  expect(img.getAttribute("src")).toBe("https://example.test/signed/receipt.jpg");
  expect(calls).toEqual([{ action: "photo", path: PHOTO }]);
  expect(screen.getByRole("status").textContent).toContain("could not be read");
});

test("approving needs a wallet; with one it records the draft there", async () => {
  const noWallet = await createInboxItem({ source: "MANUAL", description: "No wallet", amount: 5000, category: "Lainnya" });
  renderDialog((await fetchInbox()).find((i) => i.id === noWallet.id)!);
  const before = fakeSupabase.tables.transactions.length;
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  });
  expect(screen.getByRole("alert").textContent).toBe("Choose a wallet first.");
  expect(fakeSupabase.tables.transactions.length).toBe(before);
  cleanup();

  let closed = false;
  const withWallet = await createInboxItem({ source: "MANUAL", description: "With wallet", amount: 7000, category: "Lainnya", wallet_id: BCA });
  renderDialog((await fetchInbox()).find((i) => i.id === withWallet.id)!, () => (closed = true));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  });
  await waitFor(() => expect(closed).toBe(true));
  const tx = fakeSupabase.tables.transactions.at(-1)!;
  expect(tx.description).toBe("With wallet");
  expect(tx.wallet_id).toBe(BCA);
  expect((await fetchInbox()).some((i) => i.id === withWallet.id)).toBe(false);
});

test("discard asks first and records nothing", async () => {
  globalThis.confirm = () => true;
  const item = await createInboxItem({ source: "MANUAL", description: "Throw away", amount: 3000, wallet_id: BCA });
  const before = fakeSupabase.tables.transactions.length;
  renderDialog((await fetchInbox()).find((i) => i.id === item.id)!);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
  });
  await waitFor(async () => expect((await fetchInbox()).some((i) => i.id === item.id)).toBe(false));
  expect(fakeSupabase.tables.transactions.length).toBe(before);
});
