import React from "react";
import { Bot, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useAdvisorChat } from "../hooks/use-advisor-chat";
import { ChatMessage } from "../components/chat-message";
import { ChatComposer } from "../components/chat-composer";

export const AdvisorPage: React.FC = () => {
  const { t } = useI18n();
  const chat = useAdvisorChat();

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("advisor.title")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">{t("advisor.subtitle")}</p>
      </div>

      {/* Chat Card */}
      <Card className="h-[520px] flex flex-col justify-between overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {chat.messages.length === 0 && !chat.loadError && (
            <div className="mr-auto flex max-w-[85%] gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted text-muted-foreground">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-lg border bg-muted p-3 text-sm leading-relaxed">{t("advisor.greeting")}</div>
            </div>
          )}
          {(chat.sendError || chat.loadError) && (
            <p role="alert" className="text-sm text-destructive">
              {chat.sendError || t("common.loadFailed")}
            </p>
          )}
          {chat.messages.map((m) => (
            <ChatMessage key={m.id} message={m} locale={chat.locale} />
          ))}

          {chat.isTyping && (
            <div className="flex gap-2 items-center text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t("advisor.typing")}</span>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="p-3 border-t bg-muted/30 flex flex-wrap gap-2">
          {chat.quickPrompts.map((q, idx) => (
            <Button key={idx} variant="outline" size="sm" disabled={chat.isTyping} onClick={() => chat.send(q)} className="text-xs h-7">
              {q}
            </Button>
          ))}
        </div>

        <ChatComposer chat={chat} />
      </Card>
    </div>
  );
};
