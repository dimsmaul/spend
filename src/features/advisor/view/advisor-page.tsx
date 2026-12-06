import React, { useEffect, useRef } from "react";
import { CalendarClock, PieChart, Sparkles, TrendingUp } from "lucide-react";
import { HeaderActions } from "@/components/layout/header-actions";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useAdvisorChat } from "../hooks/use-advisor-chat";
import { ChatMessage } from "../components/chat-message";
import { ChatComposer } from "../components/chat-composer";
import { ChatHistory } from "../components/chat-history";
import { ProposalCard } from "../components/proposal-card";

/** One icon per quick prompt, in their order. */
const PROMPT_ICONS = [PieChart, CalendarClock, TrendingUp];

export const AdvisorPage: React.FC = () => {
  const { t } = useI18n();
  const chat = useAdvisorChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const isEmpty = chat.messages.length === 0 && !chat.pending && !chat.offer;

  // keep the newest message in view
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages.length, chat.isTyping, chat.offer]);

  return (
    // fills what is left under the header: page padding, plus the inset margin from md up
    <div className="mx-auto flex h-[calc(100svh-var(--header-height,3rem)-2rem)] w-full max-w-3xl flex-col gap-3 md:h-[calc(100svh-var(--header-height,3rem)-4rem)]">
      <h1 className="sr-only">{t("advisor.title")}</h1>
      <HeaderActions>
        <ChatHistory chat={chat} />
      </HeaderActions>

      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {isEmpty && !chat.loadError ? (
          <div className="m-auto flex w-full flex-col items-center gap-6 py-4 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles className="size-6" />
            </span>
            <div className="flex flex-col gap-2">
              <p className="text-xl font-semibold tracking-tight">{t("advisor.title")}</p>
              <p className="mx-auto max-w-lg text-sm text-muted-foreground">{t("advisor.greeting")}</p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-3">
              {chat.quickPrompts.map((prompt, i) => {
                const Icon = PROMPT_ICONS[i % PROMPT_ICONS.length];
                return (
                  <Button
                    key={prompt}
                    variant="outline"
                    disabled={chat.isTyping}
                    onClick={() => chat.send(prompt)}
                    className="h-auto flex-col items-start justify-start gap-2 p-3 text-left whitespace-normal"
                  >
                    <Icon className="text-muted-foreground" />
                    <span>{prompt}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6 py-2">
            {chat.messages.map((m) => (
              <ChatMessage key={m.id} message={m} locale={chat.locale} image={chat.pictures[m.id]} />
            ))}
            {chat.pending && (
              <ChatMessage
                message={{ id: "pending", role: "user", text: chat.pending, created_at: new Date().toISOString() }}
                locale={chat.locale}
                image={chat.pendingImage}
              />
            )}
            <ProposalCard chat={chat} />
            {chat.isTyping && (
              <div role="status" className="flex items-center gap-3 text-xs text-muted-foreground">
                <span aria-hidden className="flex gap-1">
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
                      style={{ animationDelay: `${delay}ms` }}
                    />
                  ))}
                </span>
                {t("advisor.typing")}
              </div>
            )}
          </div>
        )}
      </div>

      {(chat.sendError || chat.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {chat.sendError || t("common.loadFailed")}
        </p>
      )}

      {!isEmpty && (
        <div className="flex shrink-0 gap-2 overflow-x-auto">
          {chat.quickPrompts.map((prompt) => (
            <Button
              key={prompt}
              variant="outline"
              size="sm"
              disabled={chat.isTyping}
              onClick={() => chat.send(prompt)}
              className="shrink-0 rounded-full"
            >
              {prompt}
            </Button>
          ))}
        </div>
      )}

      <ChatComposer chat={chat} />
    </div>
  );
};
