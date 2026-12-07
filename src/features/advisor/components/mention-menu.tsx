import React from "react";
import { Handshake, Inbox, ListFilter, PiggyBank, Receipt, Repeat, Target, Wallet, type LucideIcon } from "lucide-react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { mentionWord, type MentionKind } from "../domain/mentions";

export const MENTION_META: Record<MentionKind, { label: string; icon: LucideIcon }> = {
  transactions: { label: "nav.transactions", icon: Receipt },
  budgets: { label: "nav.budget", icon: PiggyBank },
  wallets: { label: "nav.wallets", icon: Wallet },
  goals: { label: "nav.goals", icon: Target },
  debts: { label: "nav.debts", icon: Handshake },
  recurring: { label: "nav.recurring", icon: Repeat },
  rules: { label: "categoryRules.title", icon: ListFilter },
  inbox: { label: "nav.inbox", icon: Inbox },
};

interface MentionMenuProps {
  kinds: MentionKind[];
  active: number;
  locale: "en" | "id";
  onPick: (kind: MentionKind) => void;
  onHover: (index: number) => void;
}

/**
 * The "@" list above the composer, styled like shadcn's dropdown menu. The menu component itself
 * would take the focus, and the user has to keep typing in the box while the list narrows.
 */
export const MentionMenu: React.FC<MentionMenuProps> = ({ kinds, active, locale, onPick, onHover }) => {
  const { t } = useI18n();

  return (
    <div
      id="mention-menu"
      role="listbox"
      className="absolute bottom-full left-0 z-20 mb-2 w-64 max-w-full rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2"
    >
      {kinds.map((kind, i) => {
        const { label, icon: Icon } = MENTION_META[kind];
        return (
          <div
            key={kind}
            id={`mention-${kind}`}
            role="option"
            aria-selected={i === active}
            // mousedown, not click: the textarea must not lose its focus and cursor
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(kind);
            }}
            onMouseEnter={() => onHover(i)}
            className={cn(
              "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none",
              i === active && "bg-accent text-accent-foreground",
            )}
          >
            <Icon className="size-4 text-muted-foreground" />
            <span className="font-medium">@{mentionWord(kind, locale)}</span>
            <span className="ml-auto truncate text-xs text-muted-foreground">{t(label)}</span>
          </div>
        );
      })}
    </div>
  );
};
