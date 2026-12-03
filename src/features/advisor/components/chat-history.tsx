import React, { useState } from "react";
import { Check, History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { splitFile } from "../domain/attachment";
import type { useAdvisorChat } from "../hooks/use-advisor-chat";
import { useAdvisorSessions } from "../query/queries";

/** "New chat" and the list of past chats in a side sheet. */
export const ChatHistory: React.FC<{ chat: ReturnType<typeof useAdvisorChat> }> = ({ chat }) => {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const sessions = useAdvisorSessions(open);
  // "Following the newest" means the first in the list is the open one.
  const openId = chat.choice === undefined ? sessions.data?.[0]?.id : chat.choice;

  const day = (created: string) =>
    new Date(created).toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  return (
    <div className="flex shrink-0 justify-end gap-2">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={<Button variant="outline" size="sm" disabled={chat.isTyping} />}>
          <History />
          {/* icon only on phones; the words stay for screen readers */}
          <span className="sr-only sm:not-sr-only">{t("advisor.history")}</span>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t("advisor.history")}</SheetTitle>
            <SheetDescription>{t("advisor.historyDesc")}</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4">
            {sessions.isError && (
              <p role="alert" className="text-sm text-destructive">
                {t("common.loadFailed")}
              </p>
            )}
            {sessions.isLoading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
            {sessions.data?.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("advisor.historyEmpty")}</p>
            )}
            {sessions.data?.map((session) => {
              const isOpen = session.id === openId;
              return (
                <button
                  key={session.id}
                  type="button"
                  aria-current={isOpen ? "true" : undefined}
                  onClick={() => {
                    chat.openChat(session.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex shrink-0 items-center gap-3 rounded-lg border p-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                    isOpen && "bg-muted",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="line-clamp-2 text-sm font-medium">{splitFile(session.title).text || splitFile(session.title).file || t("advisor.untitled")}</span>
                    <span className="text-xs text-muted-foreground">
                      {day(session.created_at)} · {t("advisor.messageCount", { count: String(session.messages) })}
                    </span>
                  </span>
                  {isOpen && <Check className="size-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
      <Button size="sm" disabled={chat.isTyping} onClick={() => chat.openChat(null)}>
        <Plus />
        <span className="sr-only sm:not-sr-only">{t("advisor.newChat")}</span>
      </Button>
    </div>
  );
};
