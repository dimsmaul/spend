import { describe, it, expect, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { RecurringPage } from "../view/recurring-page";
import * as recurringApi from "../query/recurring";

function renderPage() {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter>
          <RecurringPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("RecurringPage: one click = one request", () => {
  it("clicking pause repeatedly while the request is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const toggleSpy = spyOn(recurringApi, "togglePauseRecurringRule").mockImplementation(async () => {
      await gate;
    });

    renderPage();
    const toggle = await screen.findByTestId("recurring-toggle-r1");
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    await waitFor(() => expect(toggleSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(toggleSpy).toHaveBeenCalledTimes(1));
  });

  it("submitting the create form repeatedly while the save is in flight calls the API ONCE", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const createSpy = spyOn(recurringApi, "createRecurringRule").mockImplementation(async (r: any) => {
      await gate;
      return { id: "new", ...r } as any;
    });

    renderPage();
    await screen.findByTestId("recurring-toggle-r1");
    fireEvent.click(screen.getByRole("button", { name: /Tambah Jadwal Rutin/ }));
    const name = await screen.findByPlaceholderText(/Contoh: Netflix/);
    fireEvent.change(name, { target: { value: "Gym" } });
    fireEvent.change(screen.getByPlaceholderText(/Misal: 150000/), { target: { value: "300000" } });
    const form = name.closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
  });
});
