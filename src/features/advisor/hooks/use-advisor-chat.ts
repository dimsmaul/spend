import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n";
import { addMonths, DEFAULT_CUTOFF, periodEnd, periodOf, periodStart, todayLocal } from "@/features/cutoff/query/cutoff-math";
import { useCutoff } from "@/features/cutoff/query/queries";
import { buildContext, MAX_CONTEXT } from "../domain/context";
import { findMentions, PERIOD_KINDS } from "../domain/mentions";
import { askAdvisor, loadContextData } from "../query/ask-advisor";
import { createSession } from "../query/advisor";
import { messagesQuery, useAdvisorMessages, useSendAdvisorMessage, type SessionChoice } from "../query/queries";
import { messageSchema, type MessageValues } from "../validation/message-schemas";

export function useAdvisorChat() {
  const { t, locale } = useI18n();
  const client = useQueryClient();
  const [choice, setChoice] = useState<SessionChoice>(undefined);
  const { data: messages = [], isError: loadError } = useAdvisorMessages(choice);
  const sendMessageMutation = useSendAdvisorMessage();
  const cutoffQuery = useCutoff();

  // The question being answered, and how long the chat was when it was sent.
  const [pending, setPending] = useState<{ text: string; after: number } | null>(null);
  const [monthsBack, setMonthsBack] = useState(0);
  const run = useSingleFlight();
  const [sendError, setSendError] = useState<string | null>(null);

  const form = useForm<MessageValues>({
    resolver: zodResolver(messageSchema),
    defaultValues: { message: "" },
  });
  const message = form.watch("message");

  const cutoff = cutoffQuery.data ?? DEFAULT_CUTOFF;
  const label = addMonths(periodOf(todayLocal(), cutoff), -monthsBack);
  const period = { label, start: periodStart(label, cutoff), end: periodEnd(label, cutoff) };
  const mentions = findMentions(message);
  const isTyping = pending !== null;

  const quickPrompts = [t("advisor.prompt1"), t("advisor.prompt2"), t("advisor.prompt3")];

  const send = async (text: string) => {
    const question = text.trim();
    // The period must follow the saved cut-off, so wait until it is known.
    if (!question || isTyping || cutoffQuery.isLoading) return;

    form.reset({ message: "" });
    setSendError(null);
    setPending({ text: question, after: messages.length });
    try {
      const kinds = findMentions(question);
      const context = buildContext(kinds, await loadContextData(kinds, period), period, todayLocal());
      if (context.length > MAX_CONTEXT) throw new Error("advisor.errors.context_too_long");
      const reply = await askAdvisor({
        message: question,
        context,
        history: messages.slice(-10).map(({ role, text: body }) => ({ role, text: body })),
      });
      // Saved only once there is an answer, so a failed question leaves no orphan in the history.
      // A new chat gets its session now; otherwise it goes into the open (or newest) one.
      const sessionId = choice === null ? await createSession() : choice;
      await sendMessageMutation.mutateAsync({ role: "user", text: question, sessionId });
      await sendMessageMutation.mutateAsync({ role: "model", text: reply, sessionId });
      if (choice === null) {
        // Loaded before switching to it, so the chat does not blink empty.
        await client.fetchQuery(messagesQuery(sessionId));
        setChoice(sessionId);
      }
      setMonthsBack(0);
    } catch (err) {
      // The question goes back into the box, so it can be sent again (unless a new one was typed).
      if (!form.getValues("message")) form.setValue("message", question);
      setSendError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
    } finally {
      setPending(null);
    }
  };

  const guardedSend = (text: string) => run(() => send(text));
  const onSubmit = (values: MessageValues) => guardedSend(values.message);

  /** Switching is off while a question is being answered, so the answer lands in its own chat. */
  const openChat = (next: SessionChoice) => {
    if (isTyping) return;
    setSendError(null);
    setChoice(next);
  };

  return {
    choice,
    openChat,
    messages,
    locale,
    loadError,
    sendError,
    // null once the saved question has arrived, so its bubble never shows twice
    pending: pending && messages.length <= pending.after ? pending.text : null,
    isTyping,
    quickPrompts,
    form,
    onSubmit,
    send: guardedSend,
    canSend: !!message.trim() && !isTyping && !cutoffQuery.isLoading,
    mentions,
    usesPeriod: mentions.some((kind) => PERIOD_KINDS.includes(kind)),
    period,
    monthsBack,
    setMonthsBack,
  };
}
