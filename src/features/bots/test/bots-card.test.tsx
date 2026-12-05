import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import { BotsCard } from "../index";

const realConfirm = globalThis.confirm;

afterEach(() => {
  globalThis.confirm = realConfirm;
  cleanup();
  mock.restore();
});

type Bots = { platform: string; available: boolean; linked: boolean; label: string | null }[];

/** The `bot` Edge Function, reached through fetch. `answers` maps an action to its reply. */
function setup(bots: Bots, answers: Record<string, unknown> = {}) {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  const calls: any[] = [];
  spyOn(globalThis, "fetch").mockImplementation((async (_url: unknown, init: any) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    if (body.action === "status") return Response.json({ bots });
    const answer = answers[body.action] ?? { ok: true };
    if (answer instanceof Response) return answer;
    return Response.json(answer);
  }) as any);
  // Confirm dialogs fall back to the browser's confirm without the provider.
  globalThis.confirm = () => true;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <BotsCard />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return calls;
}

const BOT = (platform: string, over: Partial<Bots[number]> = {}) => ({
  platform,
  available: false,
  linked: false,
  label: null,
  ...over,
});

test("shows each platform's state", async () => {
  setup([BOT("telegram", { available: true, linked: true, label: "@synthetic_user" }), BOT("discord", { available: true }), BOT("whatsapp")]);
  await waitFor(() => expect(screen.getByText("Connected as @synthetic_user")).toBeDefined());
  expect(screen.getByText("Discord opens. Click Authorize, then use /struk.")).toBeDefined();
  expect(screen.getByText("Needs a one-time setup. Click Connect.")).toBeDefined();
});

test("connect shows the linking address as a link instead of opening a popup", async () => {
  const calls = setup([BOT("telegram", { available: true })], {
    connect: { url: "https://t.me/example_bot?start=SYNTHETICCODE" },
  });
  await waitFor(() => expect(screen.getByRole("button", { name: "Connect" })).toBeDefined());
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  });
  const link = await screen.findByRole("link", { name: "Open Telegram" });
  expect(link.getAttribute("href")).toBe("https://t.me/example_bot?start=SYNTHETICCODE");
  expect(calls.find((c) => c.action === "connect")).toEqual({ action: "connect", platform: "telegram" });
});

test("first-time setup sends the pasted values as password fields and refuses empty ones", async () => {
  const calls = setup([BOT("telegram")], { setup: { url: "https://t.me/example_bot?start=X" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Connect" })).toBeDefined());
  act(() => {
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  });
  const token = screen.getByLabelText("Token") as HTMLInputElement;
  expect(token.type).toBe("password");

  const submit = () => screen.getAllByRole("button", { name: "Connect" }).at(-1)!;
  await act(async () => {
    fireEvent.click(submit());
  });
  expect(screen.getByRole("alert").textContent).toBe("Fill in every field.");
  expect(calls.some((c) => c.action === "setup")).toBe(false);

  act(() => {
    fireEvent.change(token, { target: { value: "000000:synthetic-token" } });
  });
  await act(async () => {
    fireEvent.click(submit());
  });
  await waitFor(() =>
    expect(calls.find((c) => c.action === "setup")).toEqual({
      action: "setup",
      platform: "telegram",
      values: { token: "000000:synthetic-token" },
    }),
  );
  expect(await screen.findByRole("link", { name: "Open Telegram" })).toBeDefined();
});

test("a setup that needs a manual step lists the values to paste", async () => {
  setup([BOT("discord")], {
    setup: { manual: [{ name: "redirect_url", value: "https://example.test/functions/v1/bot-webhook/discord" }] },
  });
  await waitFor(() => expect(screen.getByRole("button", { name: "Connect" })).toBeDefined());
  act(() => {
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  });
  fireEvent.change(screen.getByLabelText("Bot token"), { target: { value: "synthetic-bot-token" } });
  fireEvent.change(screen.getByLabelText("Client secret"), { target: { value: "synthetic-secret" } });
  await act(async () => {
    fireEvent.click(screen.getAllByRole("button", { name: "Connect" }).at(-1)!);
  });
  expect(await screen.findByText("Redirect address")).toBeDefined();
  expect(screen.getByText("https://example.test/functions/v1/bot-webhook/discord")).toBeDefined();
  expect(screen.getByRole("button", { name: "I added it" })).toBeDefined();
});

test("disconnect asks first, then calls the server", async () => {
  const calls = setup([BOT("whatsapp", { available: true, linked: true, label: "+00 000" })]);
  await waitFor(() => expect(screen.getByRole("button", { name: "Disconnect" })).toBeDefined());
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
  });
  await waitFor(() => expect(calls.find((c) => c.action === "disconnect")).toEqual({ action: "disconnect", platform: "whatsapp" }));
});

test("a server error code becomes its own message", async () => {
  setup([BOT("telegram", { available: true })], {
    connect: Response.json({ error: "rate_limited" }, { status: 429 }),
  });
  await waitFor(() => expect(screen.getByRole("button", { name: "Connect" })).toBeDefined());
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  });
  expect((await screen.findByRole("alert")).textContent).toBe("Too many requests. Try again later.");
});
