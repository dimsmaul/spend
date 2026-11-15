import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { GoalsPage } from "../view/goals-page";
import * as goalsApi from "../query/goals";

function renderPage() {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <GoalsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("GoalsPage: one click = one request", () => {
  it("clicking delete repeatedly while the request is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const deleteSpy = spyOn(goalsApi, "deleteGoal").mockImplementation(async () => {
      await gate;
    });
    const original = globalThis.confirm;
    globalThis.confirm = (() => true) as typeof confirm;

    renderPage();
    await screen.findByText("Dana Darurat 6 Bulan");
    const del = screen.getByLabelText(/Hapus Dana Darurat/);
    fireEvent.click(del);
    fireEvent.click(del);
    fireEvent.click(del);
    await waitFor(() => expect(deleteSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
    globalThis.confirm = original;
  });

  it("submitting the deposit form repeatedly while the save is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const depositSpy = spyOn(goalsApi, "depositToGoal").mockImplementation(async () => {
      await gate;
    });

    renderPage();
    const card = (await screen.findByText("Dana Darurat 6 Bulan")).closest("[data-slot=card]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: /Setor/ }));
    const amount = await screen.findByPlaceholderText(/Misal: 500000/);
    fireEvent.change(amount, { target: { value: "1000" } });
    const form = amount.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(depositSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(depositSpy).toHaveBeenCalledTimes(1));
  });
});
