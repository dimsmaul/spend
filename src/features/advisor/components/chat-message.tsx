import React from "react";
import { Sparkles } from "lucide-react";
import type { AIAdvisorMessage } from "@/types";

interface ChatMessageProps {
  message: AIAdvisorMessage;
  locale: string;
}

/** The user's words sit in a bubble on the right; answers read as plain text beside the advisor's mark. */
export const ChatMessage: React.FC<ChatMessageProps> = ({ message: m, locale }) => {
  const isUser = m.role === "user";
  const time = new Date(m.created_at).toLocaleTimeString(locale === "id" ? "id-ID" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className={isUser ? "ml-auto flex max-w-[85%] flex-col items-end gap-1" : "flex gap-3"}>
      {!isUser && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </span>
      )}
      <div className={`flex min-w-0 flex-col gap-1 ${isUser ? "items-end" : "pt-1.5"}`}>
        <p
          className={`text-sm leading-relaxed break-words whitespace-pre-line ${
            isUser ? "rounded-2xl rounded-br-sm bg-muted px-4 py-2.5" : ""
          }`}
        >
          {m.text}
        </p>
        <span className="text-[10px] text-muted-foreground">{time}</span>
      </div>
    </div>
  );
};
