import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import * as walletQueries from "@/features/wallets/query/queries";
import * as inboxQueries from "../query/queries";
import * as inboxApi from "../query/inbox";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { InboxPage } from "../index";

const ITEM = {
  id: "i1",
  source: "MANUAL",
  description: "Kopi",
  amount: 25000,
  date: "2026-11-01",
  category: "Kuliner",
  wallet_id: null,
  status: "PENDING",
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale="id">
        <MemoryRouter>
          <InboxPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
}

beforeEach(() => {
  const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  spyOn(walletQueries, "useWallets").mockReturnValue(ok([]));
  spyOn(inboxQueries, "useInbox").mockReturnValue(ok([ITEM]));
});
afterEach(cleanup);

describe("InboxPage: repeated actions while a request is in flight", () => {
  it("clicking approve 3 times while approving calls approveInboxItem once", async () => {
    const g = gate();
    const approveSpy = spyOn(inboxApi, "approveInboxItem").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    const btn = screen.getAllByText("Setujui")[0].closest("button")!;
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(approveSpy).toHaveBeenCalled());
    g.release();
    await new Promise((r) => setTimeout(r, 20));
    expect(approveSpy).toHaveBeenCalledTimes(1);
  });

  it("different rows run at once: approving row 1 does not block row 2 (keyed per item id)", async () => {
    const g = gate();
    const approveSpy = spyOn(inboxApi, "approveInboxItem").mockImplementation(async () => {
      await g.promise;
    });
    const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
    spyOn(inboxQueries, "useInbox").mockReturnValue(ok([ITEM, { ...ITEM, id: "i2", description: "Teh" }]));
    renderPage();
    const buttons = screen.getAllByText("Setujui").map((el) => el.closest("button")!);
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(approveSpy).toHaveBeenCalledTimes(2));
    g.release();
    await new Promise((r) => setTimeout(r, 20));
    expect(approveSpy).toHaveBeenCalledTimes(2);
  });

  it("clicking discard 3 times while discarding calls discardInboxItem once", async () => {
    const g = gate();
    const discardSpy = spyOn(inboxApi, "discardInboxItem").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    const btn = screen.getByRole("button", { name: "Buang draft" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(discardSpy).toHaveBeenCalled());
    g.release();
    await new Promise((r) => setTimeout(r, 20));
    expect(discardSpy).toHaveBeenCalledTimes(1);
  });
});

describe("InboxPage: bulk actions on selected drafts", () => {
  const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  const ITEMS = [ITEM, { ...ITEM, id: "i2", description: "Teh" }, { ...ITEM, id: "i3", description: "Roti" }];

  it("approves only the ticked drafts, in order, then clears the selection", async () => {
    spyOn(inboxQueries, "useInbox").mockReturnValue(ok(ITEMS));
    const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(screen.getByLabelText("Pilih Kopi"));
    fireEvent.click(screen.getByLabelText("Pilih Roti"));
    expect(screen.getByText("2 dipilih")).toBeTruthy();
    fireEvent.click(screen.getByText("Setujui (2)").closest("button")!);
    await waitFor(() => expect(approveSpy).toHaveBeenCalledTimes(2));
    expect(approveSpy.mock.calls.map((c) => c[0].id)).toEqual(["i1", "i3"]);
    await waitFor(() => expect(screen.queryByText("2 dipilih")).toBeNull());
  });

  it("the page checkbox selects every draft on the page for discarding", async () => {
    spyOn(inboxQueries, "useInbox").mockReturnValue(ok(ITEMS));
    const discardSpy = spyOn(inboxApi, "discardInboxItem").mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(screen.getByLabelText("Pilih halaman ini"));
    fireEvent.click(screen.getByText("Buang (3)").closest("button")!);
    await waitFor(() => expect(discardSpy).toHaveBeenCalledTimes(3));
    expect(discardSpy.mock.calls.map((c) => c[0])).toEqual(["i1", "i2", "i3"]);
  });
});
