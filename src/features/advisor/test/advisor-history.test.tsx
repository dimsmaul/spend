import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as advisorApi from "../query/advisor";
import * as askApi from "../query/ask-advisor";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

const message = (id: string, role: "user" | "model", text: string) => ({
  id,
  role,
  text,
  created_at: "2026-11-01T10:00:00Z",
});

test("opens a past chat, and a new chat is saved into its own session", async () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  spyOn(advisorApi, "fetchAdvisorMessages").mockImplementation(async (id) =>
    id === "old" ? [message("2", "user", "pertanyaan lama")] : [message("1", "user", "chat terbaru")],
  );
  spyOn(advisorApi, "fetchAdvisorSessions").mockResolvedValue([
    { id: "new", created_at: "2026-11-02T10:00:00Z", title: "judul terbaru", messages: 2 },
    { id: "old", created_at: "2026-11-01T10:00:00Z", title: "judul lama", messages: 4 },
  ]);
  const createSession = spyOn(advisorApi, "createSession").mockResolvedValue("fresh");
  const save = spyOn(advisorApi, "saveAdvisorMessage").mockResolvedValue(message("3", "user", "x"));
  spyOn(askApi, "loadContextData").mockResolvedValue({});
  spyOn(askApi, "askAdvisor").mockResolvedValue("jawaban");

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText("chat terbaru")).toBeDefined());

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Riwayat" }));
  });
  await waitFor(() => expect(screen.getByText("judul lama")).toBeDefined());
  await act(async () => {
    fireEvent.click(screen.getByText("judul lama"));
  });
  await waitFor(() => expect(screen.getByText("pertanyaan lama")).toBeDefined());

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Chat Baru", hidden: true }));
  });
  await waitFor(() => expect(screen.queryByText("pertanyaan lama")).toBeNull());
  expect(createSession).not.toHaveBeenCalled();

  const box = screen.getByRole("textbox", { hidden: true });
  act(() => {
    fireEvent.change(box, { target: { value: "halo" } });
  });
  await act(async () => {
    fireEvent.keyDown(box, { key: "Enter" });
  });
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(createSession).toHaveBeenCalledTimes(1);
  expect(save.mock.calls.map((call) => call[0].sessionId)).toEqual(["fresh", "fresh"]);
});
