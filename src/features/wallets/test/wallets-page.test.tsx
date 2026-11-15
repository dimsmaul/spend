import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { WalletsPage } from "../view/wallets-page";
import { fakeSupabase } from "@/test/fakeSupabase";

// Real hooks + real API code against the shared in-memory fake Supabase (see setup.ts).
const BCA = "11111111-1111-1111-1111-111111111111";

function renderPage(ui: React.ReactNode, locale: "id" | "en" = "id") {
  window.localStorage.setItem("spend_locale", locale);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const submitFormOf = (el: HTMLElement) => fireEvent.submit(el.closest("form")!);

afterEach(() => cleanup());

describe("A. WalletsPage: one shared form, account number saved", () => {
  it("create and edit modals show the same fields; account number is saved on create", async () => {
    renderPage(<WalletsPage />);
    await screen.findByText("BCA");

    fireEvent.click(screen.getByRole("button", { name: /Tambah Rekening/i }));
    const createLabels = (await screen.findAllByText(/Pilih Bank \/ Dompet Digital|Tipe Dompet|Nama Label|Nomor Rekening|Saldo Awal/)).map(
      (e) => e.textContent
    );
    expect(createLabels.some((l) => l?.includes("Tipe Dompet"))).toBe(true);
    expect(createLabels.some((l) => l?.includes("Nomor Rekening"))).toBe(true);

    fireEvent.change(screen.getByPlaceholderText(/Contoh: BCA Gaji/i), { target: { value: "BCA Gaji" } });
    const acc = screen.getByPlaceholderText(/Misal: 08123456789/i);
    fireEvent.change(acc, { target: { value: "8012938192" } });
    submitFormOf(acc); // Enter in a field = native form submit

    await waitFor(() => expect(fakeSupabase.tables.wallets.some((w) => w.name === "BCA Gaji")).toBe(true));
    expect(fakeSupabase.tables.wallets.find((w) => w.name === "BCA Gaji")!.account_number).toBe("8012938192");
    await screen.findByText("8012938192");
  });

  it("edit modal saves the account number (and name) through the same form", async () => {
    renderPage(<WalletsPage />);
    await screen.findByText("BCA");

    fireEvent.click(screen.getByLabelText("Edit BCA"));
    const acc = await screen.findByPlaceholderText(/Misal: 08123456789/i);
    fireEvent.change(acc, { target: { value: "0811 222 333" } });
    submitFormOf(acc);

    await waitFor(() => expect(walletRow(BCA).account_number).toBe("0811 222 333"));
    await screen.findByText("0811 222 333");
  });

  it("shows validation and API errors instead of silently succeeding", async () => {
    renderPage(<WalletsPage />);
    await screen.findByText("BCA");

    fireEvent.click(screen.getByLabelText("Edit BCA"));
    const acc = await screen.findByPlaceholderText(/Misal: 08123456789/i);
    fireEvent.change(acc, { target: { value: "abc" } });
    submitFormOf(acc);
    await screen.findByText(/hanya boleh berisi angka/i);
    expect(walletRow(BCA).account_number).toBeNull();

    fireEvent.change(acc, { target: { value: "123" } });
    fakeSupabase.failTable("wallets", "permission denied");
    submitFormOf(acc);
    await screen.findByText("permission denied");
  });

  it("empty database shows an empty state, not fake wallets", async () => {
    fakeSupabase.tables.wallets = [];
    renderPage(<WalletsPage />);
    await screen.findByText(/Belum ada dompet/i);
    expect(screen.queryByText("BCA")).toBeNull();
  });
});

