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

test("Enter moves the question into a bubble and empties the box before the answer arrives", async () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  spyOn(advisorApi, "fetchAdvisorMessages").mockResolvedValue([]);
  spyOn(askApi, "loadContextData").mockResolvedValue({});
  let fail!: (err: Error) => void;
  spyOn(askApi, "askAdvisor").mockReturnValue(new Promise((_, reject) => (fail = reject)));

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;

  act(() => {
    fireEvent.change(box(), { target: { value: "halo advisor" } });
  });
  await act(async () => {
    fireEvent.keyDown(box(), { key: "Enter" });
  });

  await waitFor(() => expect(screen.getByRole("status")).toBeDefined());
  expect(box().value).toBe("");
  expect(screen.getByText("halo advisor", { selector: "p" })).toBeDefined();

  // a failed question goes back into the box
  await act(async () => {
    fail(new Error("advisor.errors.failed"));
  });
  await waitFor(() => expect(box().value).toBe("halo advisor"));
  expect(screen.getByRole("alert").textContent).toContain("Advisor tidak bisa menjawab");
});
