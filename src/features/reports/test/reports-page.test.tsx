// @ts-nocheck
import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/i18n";
import { ReportsPage } from "../index";

function renderPage(locale: "id" | "en") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale={locale}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe("ReportsPage", () => {
  afterEach(() => cleanup());

  it("switches text by locale", () => {
    renderPage("en");
    expect(screen.getByText("Financial Reports & Analytics")).toBeDefined();
    cleanup();
    renderPage("id");
    expect(screen.getByText("Laporan & Analitik Keuangan")).toBeDefined();
  });
});
