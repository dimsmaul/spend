import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { fakeSupabase } from "@/test/fakeSupabase";
import { CutoffCard } from "../components/cutoff-card";
import { fetchCutoff } from "../query/cutoff";

afterEach(() => cleanup());

function renderCard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale="id">
        <CutoffCard />
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe("CutoffCard", () => {
  it("defaults to plain calendar months when nothing is saved", async () => {
    expect(await fetchCutoff()).toEqual({ mode: "FIXED_DAY", day: 1, starts: {} });
    renderCard();
    expect(await screen.findByTestId("cutoff-preview")).toBeDefined();
  });

  it("saves the last-workday rule plus a special month, and reads it back", async () => {
    renderCard();
    fireEvent.click(await screen.findByText("Hari kerja terakhir (Sen-Jum) di bulan sebelumnya"));
    fireEvent.click(screen.getByText("Tambah bulan khusus"));
    fireEvent.change(screen.getByLabelText("Bulan budget"), { target: { value: "2026-06" } });
    fireEvent.change(screen.getByPlaceholderText("Mulai tanggal"), { target: { value: "2026-05-28" } });
    fireEvent.submit(document.getElementById("cutoff-form")!);
    await waitFor(() => expect(fakeSupabase.tables.app_settings.length).toBe(1));
    expect(await fetchCutoff()).toEqual({ mode: "LAST_WORKDAY", day: 1, starts: { "2026-06": "2026-05-28" } });
  });

  it("saves the last-day rule", async () => {
    renderCard();
    fireEvent.click(await screen.findByText("Hari terakhir di bulan sebelumnya (tanggal 28, 29, 30, atau 31)"));
    expect(screen.queryByLabelText("Tanggal cut-off")).toBeNull(); // no day to pick
    fireEvent.submit(document.getElementById("cutoff-form")!);
    await waitFor(() => expect(fakeSupabase.tables.app_settings.length).toBe(1));
    expect((await fetchCutoff()).mode).toBe("LAST_DAY");
  });

  it("rejects a day outside 1-31 and saves nothing", async () => {
    renderCard();
    const day = (await screen.findByLabelText("Tanggal cut-off")) as HTMLInputElement;
    fireEvent.change(day, { target: { value: "40" } });
    fireEvent.submit(document.getElementById("cutoff-form")!);
    expect(await screen.findByText("Isi tanggal antara 1 dan 31.")).toBeDefined();
    expect(fakeSupabase.tables.app_settings.length).toBe(0);
  });
});
