// @ts-nocheck
import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { DashboardPage } from "../index";

function renderPage(locale: "id" | "en") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider initialLocale={locale}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe("DashboardPage", () => {
  afterEach(() => cleanup());

  it("switches text by locale", () => {
    renderPage("en");
    expect(screen.getByText("Net Worth")).toBeDefined();
    cleanup();
    renderPage("id");
    expect(screen.getByText("Kekayaan Bersih")).toBeDefined();
  });
});
