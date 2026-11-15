import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { WalletsPage } from "../view/wallets-page";
import * as walletsApi from "../query/wallets";

function renderPage() {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <WalletsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("WalletsPage: one click = one request", () => {
  it("submitting the create form repeatedly while the save is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const createSpy = spyOn(walletsApi, "createWallet").mockImplementation(async (w: any) => {
      await gate;
      return { id: "new", ...w } as any;
    });

    renderPage();
    await screen.findByText("BCA");
    fireEvent.click(screen.getByRole("button", { name: /Tambah Rekening/i }));
    const name = await screen.findByPlaceholderText(/Contoh: BCA Gaji/i);
    fireEvent.change(name, { target: { value: "BCA Gaji" } });
    const form = name.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
  });

  it("clicking delete repeatedly while the request is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const deleteSpy = spyOn(walletsApi, "deleteWallet").mockImplementation(async () => {
      await gate;
    });
    const original = globalThis.confirm;
    globalThis.confirm = (() => true) as typeof confirm;

    renderPage();
    await screen.findByText("BCA");
    const del = screen.getByLabelText("Hapus BCA");
    fireEvent.click(del);
    fireEvent.click(del);
    fireEvent.click(del);
    await waitFor(() => expect(deleteSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
    globalThis.confirm = original;
  });
});
