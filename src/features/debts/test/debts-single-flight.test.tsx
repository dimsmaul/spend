import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { DebtsPage } from "../view/debts-page";
import * as debtsApi from "../query/debts";

function renderPage() {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <DebtsPage />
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

afterEach(() => cleanup());

describe("DebtsPage: repeated actions while a request is in flight call the API once", () => {
  it("create: submitting the form 3 times creates ONE debt", async () => {
    const g = gate();
    const spy = spyOn(debtsApi, "createDebt").mockImplementation(async () => {
      await g.promise;
      return {} as any;
    });
    renderPage();
    await screen.findByText("Budi Santoso");
    fireEvent.click(screen.getByRole("button", { name: /Catat Utang \/ Piutang/ }));
    const name = await screen.findByPlaceholderText(/Misal: Andi/);
    fireEvent.change(name, { target: { value: "Siti" } });
    fireEvent.change(screen.getByPlaceholderText(/Contoh: 1000000/), { target: { value: "250000" } });
    const form = name.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    g.release();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });

  it("pay: submitting the installment form 3 times pays ONCE", async () => {
    const g = gate();
    const spy = spyOn(debtsApi, "recordDebtPayment").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    const card = (await screen.findByText("Cicilan Laptop")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Bayar \/ Cicil/ }));
    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    fireEvent.change(amount, { target: { value: "500000" } });
    const form = amount.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    g.release();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });

  it("settle: clicking 'Lunasi' 3 times settles ONCE", async () => {
    const g = gate();
    const spy = spyOn(debtsApi, "recordDebtPayment").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    const card = (await screen.findByText("Budi Santoso")).closest("[data-slot=card]") as HTMLElement;
    const btn = within(card).getByRole("button", { name: "Lunasi" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    g.release();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });

  it("edit: submitting the edit form 3 times updates ONCE", async () => {
    const g = gate();
    const spy = spyOn(debtsApi, "updateDebt").mockImplementation(async () => {
      await g.promise;
      return {} as any;
    });
    renderPage();
    await screen.findByText("Budi Santoso");
    fireEvent.click(screen.getByLabelText("Ubah Budi Santoso"));
    const name = await screen.findByDisplayValue("Budi Santoso");
    const form = name.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    g.release();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });

  it("per-row key: two different rows settle at once, the same row 3 clicks settles ONCE", async () => {
    const g = gate();
    const spy = spyOn(debtsApi, "recordDebtPayment").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    const cardA = (await screen.findByText("Budi Santoso")).closest("[data-slot=card]") as HTMLElement;
    const cardB = (await screen.findByText("Cicilan Laptop")).closest("[data-slot=card]") as HTMLElement;
    const btnA = within(cardA).getByRole("button", { name: "Lunasi" });
    const btnB = within(cardB).getByRole("button", { name: "Lunasi" });
    fireEvent.click(btnA);
    fireEvent.click(btnA);
    fireEvent.click(btnA);
    fireEvent.click(btnB);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    g.release();
    await waitFor(() => expect(btnA.hasAttribute("disabled")).toBe(false));
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it("delete: clicking the delete button 3 times deletes ONCE", async () => {
    const g = gate();
    const original = globalThis.confirm;
    globalThis.confirm = (() => true) as typeof confirm;
    const spy = spyOn(debtsApi, "deleteDebt").mockImplementation(async () => {
      await g.promise;
    });
    renderPage();
    await screen.findByText("Budi Santoso");
    const btn = screen.getByLabelText("Hapus Budi Santoso");
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    g.release();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    spy.mockRestore();
    globalThis.confirm = original;
  });
});
