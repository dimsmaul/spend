import React from "react";
import { Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/useI18n";

export interface RowAction {
  label: string;
  icon: React.ElementType;
  onSelect: () => void;
  destructive?: boolean;
  /** disables the item; `busy` also swaps its icon for a spinner (a request is running) */
  disabled?: boolean;
  busy?: boolean;
  testId?: string;
}

interface RowActionsMenuProps {
  actions: RowAction[];
  /** accessible name of the "..." button */
  label?: string;
  testId?: string;
}

/**
 * One "..." button that opens the row's actions, instead of a stack of icon buttons.
 * Clicks never reach the row underneath (the row itself may be clickable).
 */
export const RowActionsMenu: React.FC<RowActionsMenuProps> = ({ actions, label, testId }) => {
  const { t } = useI18n();
  const anyBusy = actions.some((a) => a.busy);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            aria-label={label ?? t("common.actions")}
            data-testid={testId}
            onClick={(e) => e.stopPropagation()}
          />
        }
      >
        {anyBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40" onClick={(e) => e.stopPropagation()}>
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <DropdownMenuItem
              key={a.label}
              disabled={a.disabled}
              data-testid={a.testId}
              className={`flex items-center gap-2 cursor-pointer ${a.destructive ? "text-destructive focus:text-destructive" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                a.onSelect();
              }}
            >
              {a.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
              <span>{a.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
