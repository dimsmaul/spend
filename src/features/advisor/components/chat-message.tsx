import React from "react";
import { Bot, User } from "lucide-react";
import type { AIAdvisorMessage } from "@/types";

interface ChatMessageProps {
  message: AIAdvisorMessage;
  locale: string;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message: m, locale }) => (
  <div
    className={`flex gap-3 max-w-[85%] ${m.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"}`}
  >
    <div className="flex h-8 w-8 items-center justify-center rounded-full border bg-muted text-muted-foreground shrink-0 text-xs">
      {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
    </div>

    <div
      className={`rounded-lg p-3 text-sm leading-relaxed ${
        m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground border"
      }`}
    >
      <p className="whitespace-pre-line">{m.text}</p>
      <span
        className={`text-[10px] mt-1.5 block text-right ${
          m.role === "user" ? "text-primary-foreground/70" : "text-muted-foreground"
        }`}
      >
        {new Date(m.created_at).toLocaleTimeString(locale === "id" ? "id-ID" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </span>
    </div>
  </div>
);
