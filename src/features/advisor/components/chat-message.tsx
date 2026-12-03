import React from "react";
import { FileText, Image as ImageIcon, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n";
import type { AIAdvisorMessage } from "@/types";
import { splitFile } from "../domain/attachment";

interface ChatMessageProps {
  message: AIAdvisorMessage;
  locale: string;
  /** The photo sent with this question, while the page is open. */
  image?: string;
}

const PHOTO = /\.(jpe?g|png|webp|heic|gif|bmp)$/i;

/** The file sent with a question: its name and type, and the photo itself while it is known. */
const FileCard: React.FC<{ name: string; image?: string }> = ({ name, image }) => {
  const { t } = useI18n();
  const photo = !!image || PHOTO.test(name);
  const kind = photo ? t("advisor.attach.photo") : (name.split(".").pop() ?? "").toUpperCase();
  return (
    <div className="flex max-w-full flex-col overflow-hidden rounded-xl border bg-background text-left">
      {image && <img src={image} alt={name} className="max-h-60 w-full max-w-64 object-cover" />}
      <div className="flex min-w-0 items-center gap-2 px-3 py-2">
        {photo ? <ImageIcon className="size-4 shrink-0 text-muted-foreground" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-medium">{name}</span>
          {kind && <span className="text-[10px] text-muted-foreground">{kind}</span>}
        </span>
      </div>
    </div>
  );
};

/** The user's words sit in a bubble on the right; answers read as plain text beside the advisor's mark. */
export const ChatMessage: React.FC<ChatMessageProps> = ({ message: m, locale, image }) => {
  const isUser = m.role === "user";
  const { file, text } = isUser ? splitFile(m.text) : { file: null, text: m.text };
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
        {file && <FileCard name={file} image={image} />}
        {text && (
          <p
            className={`text-sm leading-relaxed break-words whitespace-pre-line ${
              isUser ? "rounded-2xl rounded-br-sm bg-muted px-4 py-2.5" : ""
            }`}
          >
            {text}
          </p>
        )}
        <span className="text-[10px] text-muted-foreground">{time}</span>
      </div>
    </div>
  );
};
