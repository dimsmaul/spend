import { afterEach, expect, test } from "bun:test";
import React, { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import { ChatComposer } from "../components/chat-composer";
import type { MessageValues } from "../validation/message-schemas";

const sent: string[] = [];

const Harness: React.FC = () => {
  const form = useForm<MessageValues>({ defaultValues: { message: "" } });
  const [monthsBack, setMonthsBack] = useState(0);
  const chat = {
    form,
    onSubmit: (values: MessageValues) => void sent.push(values.message),
    locale: "id",
    isTyping: false,
    canSend: !!form.watch("message").trim(),
    mentions: [],
    usesPeriod: false,
    period: { label: "2026-12", start: "2026-12-01", end: "2026-12-31" },
    monthsBack,
    setMonthsBack,
  } as unknown as React.ComponentProps<typeof ChatComposer>["chat"];
  return <ChatComposer chat={chat} />;
};

afterEach(() => cleanup());

const type = (value: string) =>
  act(() => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value, selectionStart: value.length } });
  });
const press = (key: string) =>
  act(async () => {
    fireEvent.keyDown(screen.getByRole("textbox"), { key });
  });

test("typing @ opens the list, arrows move, Enter picks without sending", async () => {
  localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  render(
    <I18nProvider>
      <Harness />
    </I18nProvider>,
  );
  expect(screen.queryByRole("listbox")).toBeNull();

  type("review @");
  expect(screen.getAllByRole("option").length).toBe(7);

  await press("ArrowDown");
  await press("Enter");
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("review @budget ");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(sent).toEqual([]);

  type("review @budget @do");
  expect(screen.getAllByRole("option").length).toBe(1);
  await press("Escape");
  expect(screen.queryByRole("listbox")).toBeNull();
});
