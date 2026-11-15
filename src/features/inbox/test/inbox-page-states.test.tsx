import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { InboxPage } from "../index";
import { fakeSupabase } from "@/test/fakeSupabase";

function renderAt(path: string) {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/inbox" element={<InboxPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("InboxPage: empty and error states", () => {
  it("empty inbox shows no seeded fake receipts", async () => {
    renderAt("/inbox");
    await screen.findByText(/Tidak ada item|kosong|Semua beres/i);
    expect(screen.queryByText(/Kopi Kenangan/)).toBeNull();
  });

  it("load failure shows an alert", async () => {
    fakeSupabase.failTable("transaction_inbox", "inbox down");
    renderAt("/inbox");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Gagal memuat data");
  });

  it("approve failure is shown and the item stays PENDING", async () => {
    fakeSupabase.tables.transaction_inbox.push({
      id: "i1",
      source: "MANUAL",
      description: "Kopi",
      amount: 5000,
      date: "2026-11-08",
      category: "Kuliner",
      wallet_id: "11111111-1111-1111-1111-111111111111",
      status: "PENDING",
      discarded_at: null,
      created_at: "2026-11-08T00:00:00Z",
    });
    renderAt("/inbox");
    await screen.findByText("Kopi");
    fakeSupabase.failTable("transactions", "tx down");
    fireEvent.click(screen.getAllByRole("button", { name: /Setujui|Setuju/i })[0]);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("tx down");
    fakeSupabase.failTable("transactions", null);
    await waitFor(() => expect(fakeSupabase.tables.transaction_inbox[0].status).toBe("PENDING"));
  });
});
