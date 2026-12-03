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
import { splitReply, type ImportRow, type Proposal } from "../domain/actions";
import { importTransactions, moveTransactions, PartialApplyError } from "../query/apply-proposal";
import type { Transaction } from "@/types";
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
  // The change proposed by the last answer. Only kept here: a reload never offers it again.
  const [offer, setOffer] = useState<{ proposal: Proposal | null; error: string | null; sessionId?: string } | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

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
    if (!question || isTyping || applying || cutoffQuery.isLoading) return;

    form.reset({ message: "" });
    setSendError(null);
    setOffer(null);
    setApplyError(null);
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
      // The block itself is not saved: it is shown as a card instead.
      const split = splitReply(reply);
      await sendMessageMutation.mutateAsync({ role: "user", text: question, sessionId });
      await sendMessageMutation.mutateAsync({ role: "model", text: split.text || t("advisor.action.proposed"), sessionId });
      if (split.proposal || split.error) setOffer({ proposal: split.proposal, error: split.error, sessionId });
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
    if (isTyping || applying) return;
    setSendError(null);
    setOffer(null);
    setApplyError(null);
    setChoice(next);
  };

  /** Runs the confirmed change, then notes what was done in the chat. */
  const apply = async (
    resolved:
      | { kind: "import"; walletId: string; walletName: string; rows: ImportRow[] }
      | { kind: "move"; toWalletId: string; from: string; to: string; transactions: Transaction[] },
  ) => {
    if (!offer?.proposal) return;
    setApplying(true);
    setApplyError(null);
    try {
      const count =
        resolved.kind === "import"
          ? await importTransactions(resolved.walletId, resolved.rows)
          : await moveTransactions(resolved.transactions, resolved.toWalletId);
      const note =
        resolved.kind === "import"
          ? t("advisor.action.importDone", { count, wallet: resolved.walletName })
          : t("advisor.action.moveDone", { count, from: resolved.from, to: resolved.to });
      setOffer(null);
      await sendMessageMutation.mutateAsync({ role: "model", text: note, sessionId: offer.sessionId }).catch(() => {});
    } catch (err) {
      if (err instanceof PartialApplyError) {
        setApplyError(t("advisor.action.partial", { done: err.done, total: err.total }));
        // What was saved is gone from the card, so trying again does not add it twice.
        if (resolved.kind === "import" && offer.proposal.kind === "import") {
          setOffer({ ...offer, proposal: { ...offer.proposal, rows: resolved.rows.slice(err.done) } });
        }
      } else {
        setApplyError(t("advisor.action.failed"));
      }
    } finally {
      for (const key of ["transactions", "wallets", "budgets", "budget", "goals"]) {
        client.invalidateQueries({ queryKey: [key] });
      }
      setApplying(false);
    }
  };

  return {
    offer,
    applying,
    applyError,
    confirmOffer: (resolved: Parameters<typeof apply>[0]) => run(() => apply(resolved), "apply"),
    dismissOffer: () => {
      if (applying) return;
      setOffer(null);
      setApplyError(null);
    },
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
    canSend: !!message.trim() && !isTyping && !applying && !cutoffQuery.isLoading,
    mentions,
    usesPeriod: mentions.some((kind) => PERIOD_KINDS.includes(kind)),
    period,
    monthsBack,
    setMonthsBack,
  };
}
