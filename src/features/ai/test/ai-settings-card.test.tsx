import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import { AiSettingsCard } from "../index";

afterEach(() => {
  cleanup();
  mock.restore();
});

const STATUS = {
  provider: "openrouter",
  providers: [
    { id: "openrouter", model: "deepseek/x", hasKey: false },
    { id: "anthropic", model: "claude-haiku-5-5", hasKey: true },
  ],
};

function setup() {
  localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  const calls: any[] = [];
  // The Edge Function is reached through fetch.
  spyOn(globalThis, "fetch").mockImplementation((async (_url: unknown, init: any) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    return Response.json(body.action === "status" ? STATUS : { ok: true });
  }) as any);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AiSettingsCard />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return calls;
}

const key = () => screen.getByLabelText("API key") as HTMLInputElement;

test("saves a pasted key for the chosen provider and clears the box", async () => {
  const calls = setup();
  await waitFor(() => expect(key()).toBeDefined());

  act(() => {
    fireEvent.change(key(), { target: { value: "sk-or-v1-abcdefghijklmnopqrstuvwxyz" } });
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Simpan dan pakai" }));
  });
  await waitFor(() => expect(screen.getByText("Tersimpan.")).toBeDefined());

  expect(calls.find((c) => c.action === "save")).toEqual({
    action: "save",
    provider: "openrouter",
    key: "sk-or-v1-abcdefghijklmnopqrstuvwxyz",
  });
  expect(key().value).toBe("");
  expect(key().type).toBe("password");
});

test("asks for a key when the provider has none, without calling the server", async () => {
  const calls = setup();
  await waitFor(() => expect(key()).toBeDefined());

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Simpan dan pakai" }));
  });
  expect(screen.getByRole("alert").textContent).toContain("Paste API key");
  expect(calls.some((c) => c.action === "save")).toBe(false);
});

test("a provider that already has a key can be chosen without pasting one", async () => {
  const calls = setup();
  await waitFor(() => expect(key()).toBeDefined());

  act(() => {
    fireEvent.click(screen.getByRole("button", { name: "Anthropic" }));
  });
  expect(screen.getByText("Tersimpan di server")).toBeDefined();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Simpan dan pakai" }));
  });
  await waitFor(() => expect(calls.find((c) => c.action === "save")).toEqual({ action: "save", provider: "anthropic", key: "" }));
});
