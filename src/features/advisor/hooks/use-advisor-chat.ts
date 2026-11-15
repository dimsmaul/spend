import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n";
import { useAdvisorMessages, useSendAdvisorMessage } from "../query/queries";
import { messageSchema, type MessageValues } from "../validation/message-schemas";

export function useAdvisorChat() {
  const { t, locale } = useI18n();
  const { data: messages = [], isError: loadError } = useAdvisorMessages();
  const sendMessageMutation = useSendAdvisorMessage();

  const [isTyping, setIsTyping] = useState(false);
  const run = useSingleFlight();
  const [sendError, setSendError] = useState<string | null>(null);

  const form = useForm<MessageValues>({
    resolver: zodResolver(messageSchema),
    defaultValues: { message: "" },
  });

  const showError = (err: unknown) => {
    setSendError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
    setIsTyping(false);
  };

  const quickPrompts = [t("advisor.prompt1"), t("advisor.prompt2"), t("advisor.prompt3")];

  const send = async (text: string) => {
    if (!text.trim() || isTyping) return;

    form.reset({ message: "" });
    setSendError(null);
    setIsTyping(true);

    // Save user message
    try {
      await sendMessageMutation.mutateAsync({
        role: "user",
        text,
      });
    } catch (err) {
      showError(err);
      return;
    }

    // Generate intelligent financial answer
    setTimeout(async () => {
      let reply = "";
      const lower = text.toLowerCase();

      // Keywords match both locales (matching input, not displayed text)
      if (["harian", "batas", "daily", "limit"].some((k) => lower.includes(k))) {
        reply = t("advisor.replyDaily");
      } else if (["investasi", "seimbang", "invest", "balanced"].some((k) => lower.includes(k))) {
        reply = t("advisor.replyInvest");
      } else {
        reply = t("advisor.replyDefault");
      }

      try {
        await sendMessageMutation.mutateAsync({
          role: "model",
          text: reply,
        });
        setIsTyping(false);
      } catch (err) {
        showError(err);
      }
    }, 1000);
  };

  const guardedSend = (text: string) => run(() => send(text));
  const onSubmit = (values: MessageValues) => guardedSend(values.message);
  const message = form.watch("message");

  return {
    messages,
    locale,
    loadError,
    sendError,
    isTyping,
    quickPrompts,
    form,
    onSubmit,
    send: guardedSend,
    canSend: !!message.trim() && !isTyping,
  };
}
