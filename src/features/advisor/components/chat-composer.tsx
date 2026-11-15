import React from "react";
import { Controller } from "react-hook-form";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { useAdvisorChat } from "../hooks/use-advisor-chat";

interface ChatComposerProps {
  chat: ReturnType<typeof useAdvisorChat>;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({ chat }) => {
  const { t } = useI18n();
  const { form, onSubmit } = chat;

  return (
    <form id="advisor-form" onSubmit={form.handleSubmit(onSubmit)} className="p-3 border-t flex gap-2">
      <Controller
        name="message"
        control={form.control}
        render={({ field }) => (
          <Input {...field} placeholder={t("advisor.placeholder")} autoComplete="off" className="flex-1" />
        )}
      />
      <Button type="submit" disabled={!chat.canSend} size="sm">
        {chat.isTyping ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </form>
  );
};
