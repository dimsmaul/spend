import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n";
import { addMonths, DEFAULT_CUTOFF, periodEnd, periodOf, periodStart, todayLocal } from "@/features/cutoff/query/cutoff-math";
import { useCutoff } from "@/features/cutoff/query/queries";
import { buildContext, MAX_CONTEXT, todayLine, type Period, type RefMap } from "../domain/context";
import { findMentions, PERIOD_KINDS } from "../domain/mentions";
import { splitReply, waitsForConfirm, type Change, type ImportRow, type Proposal, type SplitReply } from "../domain/actions";
import { receipt } from "../domain/receipt";
import { attachedSection, readAttachment, withFile, type Attachment } from "../domain/attachment";
import { importTransactions, moveTransactions, PartialApplyError } from "../query/apply-proposal";
import { ChangeError, runChanges } from "../query/apply-changes";
import { fetchCategories } from "@/features/categories/query/categories";
import { createInboxItems } from "@/features/inbox/query/inbox";
import type { Transaction } from "@/types";
import { applyBulkEdit, type BulkPlan } from "@/features/transactions";
import { askAdvisor, loadContextData } from "../query/ask-advisor";
import { createSession } from "../query/advisor";
import { messagesQuery, useAdvisorMessages, useSendAdvisorMessage, type SessionChoice } from "../query/queries";
import { messageSchema, type MessageValues } from "../validation/message-schemas";
import { useCurrencyStore } from "@/stores/currencyStore";

/** An answer that was saved, with what its refs point at. */
interface Answered {
  split: SplitReply;
  sessionId?: string;
  refs: RefMap;
  period: Period;
}

export function useAdvisorChat() {
  const { t, locale, formatCurrency } = useI18n();
  const client = useQueryClient();
  const [choice, setChoice] = useState<SessionChoice>(undefined);
  const { data: messages = [], isError: loadError } = useAdvisorMessages(choice);
  const sendMessageMutation = useSendAdvisorMessage();
  const cutoffQuery = useCutoff();

  // The question being answered, and how long the chat was when it was sent.
  const [pending, setPending] = useState<{ text: string; after: number; image?: string } | null>(null);
  const [monthsBack, setMonthsBack] = useState(0);
  const run = useSingleFlight();
  const [sendError, setSendError] = useState<string | null>(null);
  // The change proposed by the last answer. Only kept here: a reload never offers it again.
  const [offer, setOffer] = useState<{
    proposal: Proposal | null;
    error: string | null;
    sessionId?: string;
    /** What the refs in the answer point at, from the data sent with the question. */
    refs?: RefMap;
    period?: Period;
  } | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  // The file picked for the next message. It leaves the box once sent, like the question.
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  // The last document sent in this chat. Only kept here: it goes with later questions, so "the next
  // 100 rows" can be asked, until the user removes it or opens another chat.
  const [carried, setCarried] = useState<Attachment | null>(null);
  // Photos of the questions sent since the page opened, by message id. Never saved: after a reload
  // only the file name is shown.
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [attaching, setAttaching] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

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
    if (!question || isTyping || applying || attaching || cutoffQuery.isLoading) return;

    // A newly picked file wins over the one from earlier.
    const fresh = attachment;
    const file = fresh ?? carried;
    const shown = fresh ? withFile(fresh.name, question) : question;
    form.reset({ message: "" });
    setAttachment(null);
    setAttachError(null);
    setSendError(null);
    setOffer(null);
    setApplyError(null);
    setPending({ text: shown, after: messages.length, image: fresh?.image });
    let answered: Answered | null = null;
    try {
      const kinds = findMentions(question);
      const refs: RefMap = new Map();
      // The file goes last, so nothing in it can pass for one of the record sections.
      const records = buildContext(kinds, await loadContextData(kinds, period), period, todayLocal(), refs);
      const context = [
        // A statement often prints day and month only.
        records || (file ? todayLine(todayLocal(), useCurrencyStore.getState().base) : ""),
        file?.text ? attachedSection(file) : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      if (context.length > MAX_CONTEXT) {
        throw new Error(file?.text ? "advisor.attach.tooLong" : "advisor.errors.context_too_long");
      }
      const reply = await askAdvisor({
        message: question,
        context,
        images: file?.image ? [file.image] : undefined,
        history: messages.slice(-10).map(({ role, text: body }) => ({ role, text: body })),
      });
      // Saved only once there is an answer, so a failed question leaves no orphan in the history.
      // A new chat gets its session now; otherwise it goes into the open (or newest) one.
      const sessionId = choice === null ? await createSession() : choice;
      // The block itself is not saved: it is shown as a card instead.
      const split = splitReply(reply);
      const saved = await sendMessageMutation.mutateAsync({ role: "user", text: shown, sessionId });
      if (fresh?.image) setPictures((all) => ({ ...all, [saved.id]: fresh.image! }));
      await sendMessageMutation.mutateAsync({ role: "model", text: split.text || t("advisor.action.proposed"), sessionId });
      answered = { split, sessionId, refs, period };
      // A document goes with later questions, for the next batch of rows; a photo is not sent again.
      if (fresh) setCarried(fresh.text ? fresh : null);
      if (choice === null) {
        // Loaded before switching to it, so the chat does not blink empty.
        await client.fetchQuery(messagesQuery(sessionId));
        setChoice(sessionId);
      }
      setMonthsBack(0);
    } catch (err) {
      // The question goes back into the box, so it can be sent again (unless a new one was typed).
      if (!form.getValues("message")) form.setValue("message", question);
      // So does the file, unless another one was picked meanwhile.
      if (fresh) setAttachment((picked) => picked ?? fresh);
      setSendError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
    } finally {
      setPending(null);
    }
    // Outside the try above: the question is saved by now, so a failed change must not put it back
    // in the box, where sending it again would make the changes twice.
    if (answered) await handleProposal(answered);
  };

  /** Why a change failed, in the user's words. */
  const reasonOf = (reason: unknown) =>
    reason instanceof ChangeError
      ? t(reason.message, reason.params)
      : reason instanceof Error && reason.message
        ? t(reason.message)
        : t("advisor.action.failed");

  /**
   * Runs changes in order and saves a receipt in the chat. Returns how many were made; the receipt
   * names the one that failed and why.
   */
  const runAndNote = async (changes: Change[], refs: RefMap, period: Period, sessionId?: string) => {
    setApplying(true);
    let done = changes.length;
    let note: string;
    try {
      await runChanges(changes, refs, period);
      note = receipt(changes, done, refs, { t, money: formatCurrency });
    } catch (err) {
      done = err instanceof PartialApplyError ? err.done : 0;
      note = receipt(changes, done, refs, { t, money: formatCurrency }, reasonOf(err instanceof PartialApplyError ? err.reason : err));
    } finally {
      for (const key of ["transactions", "wallets", "budgets", "budget", "goals", "categories", "recurring", "category-rules", "inbox"]) {
        client.invalidateQueries({ queryKey: [key] });
      }
      setApplying(false);
    }
    // Budgets only count categories that exist, so a new name is pointed out.
    const used = changes
      .slice(0, done)
      .map((change) =>
        change.kind === "transaction" && change.op === "add" ? change.category : change.kind === "transaction" && change.op === "edit" ? change.fields.category : undefined,
      )
      .filter((name): name is string => !!name);
    if (used.length) {
      const known = new Set((await fetchCategories().catch(() => [])).map((c) => c.name));
      const unknown = [...new Set(used)].filter((name) => !known.has(name));
      if (unknown.length && known.size) note += `\n${t("advisor.action.unknownCategories", { list: unknown.join(", ") })}`;
    }
    await sendMessageMutation.mutateAsync({ role: "model", text: note, sessionId }).catch(() => {
      // Shown where it is always visible: no card may be open.
      setSendError(note);
    });
    return done;
  };

  /** Creates and edits run now; deletes, imports and moves wait on a card. */
  const handleProposal = async ({ split, sessionId, refs, period: asked }: Answered) => {
    const { proposal, error } = split;
    if (proposal?.kind !== "changes") {
      if (proposal || error) setOffer({ proposal, error, sessionId });
      return;
    }
    const now = proposal.changes.filter((change) => !waitsForConfirm(change));
    const later = proposal.changes.filter(waitsForConfirm);
    if (now.length) {
      const done = await runAndNote(now, refs, asked, sessionId);
      // When something failed, what was asked after it is not offered either: the user can ask again.
      if (done < now.length) return;
    }
    if (later.length) setOffer({ proposal: { kind: "changes", changes: later }, error: null, sessionId, refs, period: asked });
  };

  /** Reads a picked file on the device. A file too long to ever send is refused right away. */
  const attach = async (file: File) => {
    setAttachError(null);
    setAttaching(file.name);
    try {
      const next = await readAttachment(file);
      if (next.text && attachedSection(next).length > MAX_CONTEXT) throw new Error("advisor.attach.tooLong");
      setAttachment(next);
    } catch (err) {
      // Only our own keys are shown; a library's message is not for the user.
      const key = err instanceof Error && /^(advisor|inbox)\./.test(err.message) ? err.message : "advisor.attach.unreadable";
      setAttachError(t(key));
    } finally {
      setAttaching(null);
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
    setCarried(null);
    setChoice(next);
  };

  /**
   * Applies the bulk plan the card showed, in one database call. It never throws and keeps nothing on a
   * failure, so a failed plan stays on the card to try again.
   */
  const applyBulk = async (plan: BulkPlan) => {
    setApplying(true);
    setApplyError(null);
    try {
      const result = await applyBulkEdit(plan);
      if (result.error) {
        // One database call: a failure keeps nothing (a missing function says it is not deployed).
        setApplyError(t("transactions.bulk.failed", { error: t(result.error.message) }));
        return;
      }
      setOffer(null);
      const note = t("advisor.action.bulkDone", { count: String(result.applied.length) });
      await sendMessageMutation.mutateAsync({ role: "model", text: note, sessionId: offer?.sessionId }).catch(() => {});
    } finally {
      for (const key of ["transactions", "wallets", "budgets", "budget", "goals"]) {
        client.invalidateQueries({ queryKey: [key] });
      }
      setApplying(false);
    }
  };

  /** Runs the confirmed change, then notes what was done in the chat. */
  const apply = async (
    resolved:
      /** `inbox`: saved as drafts to review on the Inbox page instead of recorded now. */
      | { kind: "import"; walletId: string; walletName: string; rows: ImportRow[]; inbox?: boolean }
      | { kind: "move"; toWalletId: string; from: string; to: string; transactions: Transaction[] }
      | { kind: "changes"; changes: Change[] }
      | { kind: "bulk"; plan: BulkPlan },
  ) => {
    if (!offer?.proposal) return;
    if (resolved.kind === "bulk") return applyBulk(resolved.plan);
    if (resolved.kind === "changes") {
      const done = await runAndNote(resolved.changes, offer.refs ?? new Map(), offer.period ?? period, offer.sessionId);
      // What was done is gone from the card, so trying again does not repeat it.
      setOffer(done < resolved.changes.length ? { ...offer, proposal: { kind: "changes", changes: resolved.changes.slice(done) } } : null);
      return;
    }
    setApplying(true);
    setApplyError(null);
    try {
      const count =
        resolved.kind === "import"
          ? resolved.inbox
            ? await createInboxItems(resolved.rows.map((row) => ({ ...row, wallet_id: resolved.walletId })), "MANUAL")
            : await importTransactions(resolved.walletId, resolved.rows)
          : await moveTransactions(resolved.transactions, resolved.toWalletId);
      const note =
        resolved.kind === "import"
          ? t(resolved.inbox ? "advisor.action.inboxDone" : "advisor.action.importDone", { count, wallet: resolved.walletName })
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
      for (const key of ["transactions", "wallets", "budgets", "budget", "goals", "inbox"]) {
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
    pendingImage: pending?.image,
    pictures,
    carried,
    dropCarried: () => setCarried(null),
    isTyping,
    quickPrompts,
    form,
    onSubmit,
    send: guardedSend,
    canSend: !!message.trim() && !isTyping && !applying && !attaching && !cutoffQuery.isLoading,
    attachment,
    attaching,
    attachError,
    attach,
    detach: () => {
      setAttachment(null);
      setAttachError(null);
    },
    mentions,
    usesPeriod: mentions.some((kind) => PERIOD_KINDS.includes(kind)),
    period,
    monthsBack,
    setMonthsBack,
  };
}
