import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n";
import { AppLayout } from "@/components/layout/AppLayout";

afterEach(() => cleanup());

describe("AppLayout page transition", () => {
  it("wraps the page in an animated container that is keyed by the route", () => {
    const qc = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <I18nProvider initialLocale="id">
          <MemoryRouter initialEntries={["/budget"]}>
            <AppLayout>
              <div data-testid="page" />
            </AppLayout>
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    );
    const wrapper = container.querySelector("main [data-testid='page']")!.parentElement!;
    expect(wrapper.className).toContain("animate-in");
    expect(wrapper.className).toContain("slide-in-from-bottom-3");
    expect(wrapper.className).toContain("motion-reduce:animate-none"); // respects reduced motion
  });
});
