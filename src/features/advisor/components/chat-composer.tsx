import React, { useRef, useState } from "react";
import { Controller } from "react-hook-form";
import { ArrowUp, ChevronLeft, ChevronRight, FileText, Image as ImageIcon, Loader2, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { ACCEPT } from "../domain/attachment";
import { completeMention, mentionWord, suggestMentions, type MentionKind } from "../domain/mentions";
import type { useAdvisorChat } from "../hooks/use-advisor-chat";
import { MENTION_META, MentionMenu } from "./mention-menu";

interface ChatComposerProps {
  chat: ReturnType<typeof useAdvisorChat>;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({ chat }) => {
  const { t } = useI18n();
  const { form, onSubmit, locale } = chat;
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const file = chat.attachment;
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  // the text the list was dismissed for; typing anything else brings it back
  const [dismissed, setDismissed] = useState<string | null>(null);

  const text = form.watch("message");
  const before = text.slice(0, caret);
  const suggestions = dismissed === text || chat.isTyping ? [] : suggestMentions(before, locale);
  const selected = Math.min(active, suggestions.length - 1);

  const pick = (kind: MentionKind) => {
    const head = completeMention(before, kind, locale);
    form.setValue("message", head + text.slice(caret).replace(/^ /, ""));
    setCaret(head.length);
    setActive(0);
    // after React has written the new value, put the cursor behind the mention
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(head.length, head.length);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (suggestions.length > 0) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setActive((selected + step + suggestions.length) % suggestions.length);
        return;
      }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        pick(suggestions[selected]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setDismissed(text);
        return;
      }
    }
    // Enter sends, Shift+Enter makes a new line
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    if (chat.canSend) e.currentTarget.form?.requestSubmit();
  };

  return (
    <div className="flex shrink-0 flex-col gap-2">
      {chat.usesPeriod && (
        <div className="flex items-center justify-center gap-2 text-sm font-medium">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("common.previous")}
            onClick={() => chat.setMonthsBack(chat.monthsBack + 1)}
          >
            <ChevronLeft />
          </Button>
          <span>
            {new Date(`${chat.period.label}-01T00:00:00`).toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
              month: "long",
              year: "numeric",
            })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("common.next")}
            disabled={chat.monthsBack === 0}
            onClick={() => chat.setMonthsBack(chat.monthsBack - 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}

      {(file || chat.attaching) && (
        <div className="flex">
          <span className="flex max-w-full items-center gap-1.5 rounded-full border bg-muted/50 py-1 pr-1 pl-2.5 text-xs">
            {chat.attaching ? (
              <>
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
                <span className="truncate">{t("advisor.attach.reading", { name: chat.attaching })}</span>
              </>
            ) : (
              file && (
                <>
                  {file.image ? <ImageIcon className="size-3.5 shrink-0" /> : <FileText className="size-3.5 shrink-0" />}
                  <span className="truncate font-medium">{file.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {t(`advisor.attach.${file.size.unit}`, { count: file.size.count.toLocaleString(locale === "id" ? "id-ID" : "en-US") })}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="rounded-full"
                    aria-label={t("advisor.attach.remove", { name: file.name })}
                    disabled={chat.isTyping}
                    onClick={chat.detach}
                  >
                    <X />
                  </Button>
                </>
              )
            )}
          </span>
        </div>
      )}
      {/* the document sent earlier in this chat still goes with each question, for the next rows */}
      {!file && !chat.attaching && chat.carried && (
        <p className="flex items-center gap-1 px-1 text-xs text-muted-foreground">
          <FileText className="size-3.5 shrink-0" />
          <span className="truncate">{t("advisor.attach.earlier", { name: chat.carried.name })}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="rounded-full"
            aria-label={t("advisor.attach.stop", { name: chat.carried.name })}
            disabled={chat.isTyping}
            onClick={chat.dropCarried}
          >
            <X />
          </Button>
        </p>
      )}
      {chat.attachError && (
        <p role="alert" className="px-1 text-xs text-destructive">
          {chat.attachError}
        </p>
      )}

      <div className="relative">
        {suggestions.length > 0 && (
          <MentionMenu kinds={suggestions} active={selected} locale={locale} onPick={pick} onHover={setActive} />
        )}
        <form
          id="advisor-form"
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex items-end gap-2 rounded-2xl border bg-background p-2 shadow-xs focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50"
        >
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            hidden
            data-testid="advisor-file"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              // so picking the same file again still fires
              e.target.value = "";
              if (picked) chat.attach(picked);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={t("advisor.attach.button")}
            title={t("advisor.attach.button")}
            disabled={chat.isTyping || !!chat.attaching}
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip />
          </Button>
          <Controller
            name="message"
            control={form.control}
            render={({ field }) => (
              <textarea
                {...field}
                ref={(el) => {
                  field.ref(el);
                  inputRef.current = el;
                }}
                onChange={(e) => {
                  field.onChange(e);
                  setCaret(e.target.selectionStart);
                  setActive(0);
                }}
                onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
                onKeyDown={onKeyDown}
                onPaste={(e) => {
                  // A pasted screenshot is attached like a picked photo. Copying from Excel also puts a
                  // picture of the cells on the clipboard, so when there is text, the text is pasted.
                  const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
                  if (!image || e.clipboardData.getData("text/plain") || chat.isTyping || chat.attaching) return;
                  e.preventDefault();
                  chat.attach(image);
                }}
                rows={1}
                maxLength={20000}
                placeholder={t("advisor.placeholder")}
                aria-label={t("advisor.placeholder")}
                aria-autocomplete="list"
                aria-controls={suggestions.length > 0 ? "mention-menu" : undefined}
                aria-activedescendant={suggestions.length > 0 ? `mention-${suggestions[selected]}` : undefined}
                className="field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
              />
            )}
          />
          <Button type="submit" disabled={!chat.canSend} size="icon" className="rounded-full" aria-label={t("advisor.send")}>
            {chat.isTyping ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </Button>
        </form>
      </div>

      {/* what leaves the app with the next message */}
      <p className="px-1 text-xs text-muted-foreground">
        {chat.mentions.length || file || chat.carried
          ? t("advisor.sending", {
              list: [
                ...chat.mentions.map((kind) => t(MENTION_META[kind].label)),
                ...(file || chat.carried ? [t("advisor.attach.sending", { name: (file ?? chat.carried)!.name })] : []),
              ].join(", "),
            })
          : t("advisor.sendingNothing")}
      </p>
    </div>
  );
};
