import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import * as walletQueries from "@/features/wallets/query/queries";
import * as inboxQueries from "../query/queries";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, useI18n } from "@/i18n";
import { InboxPage } from "../index";

function LocaleSwitch() {
  const { setLocale } = useI18n();
  return (
    <>
      <button data-testid="to-en" onClick={() => setLocale("en")} />
      <button data-testid="to-id" onClick={() => setLocale("id")} />
    </>
  );
}

function renderPage(ui: React.ReactNode, locale: "en" | "id" = "id") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale={locale}>
        <MemoryRouter>
          <LocaleSwitch />
          {ui}
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  spyOn(walletQueries, "useWallets").mockReturnValue(ok([]));
  spyOn(inboxQueries, "useInbox").mockReturnValue(ok([]));
});
afterEach(cleanup);

describe("Enter-to-submit: Inbox CSV dialog", () => {
  it("submitting the form opens the file chooser", async () => {
    renderPage(<InboxPage />);
    fireEvent.click(screen.getAllByText("Import Mutasi Bank")[0]);
    const drop = await screen.findByText("Klik untuk Pilih File Mutasi (.PDF / .CSV)");
    const form = drop.closest("form")!;
    expect(form).toBeTruthy();
    const fileInput = form.querySelector('input[type="file"]') as HTMLInputElement;
    let clicked = 0;
    fileInput.click = () => {
      clicked++;
    };
    fireEvent.submit(form);
    await new Promise((r) => setTimeout(r, 50));
    expect(clicked).toBe(1);
  });
});

describe("i18n switch is instant", () => {
  it("Inbox re-renders text on locale change", () => {
    renderPage(<InboxPage />, "id");
    expect(screen.getByText("Inbox Anda kosong")).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(screen.getByText("Your inbox is empty")).toBeTruthy();
  });
});
