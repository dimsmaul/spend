import React from "react";
import { useNavigate } from "react-router-dom";
import { Target, Pencil, Trash2, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Wallet } from "@/types";
import { WalletTypeIcon } from "./wallet-type-icon";

interface WalletCardProps {
  wallet: Wallet;
  connectedGoals: Goal[];
  deleteDisabled?: boolean;
  onEdit: (wallet: Wallet) => void;
  onDelete: (id: string) => void;
  onLinkGoals: (wallet: Wallet) => void;
}

export const WalletCard: React.FC<WalletCardProps> = ({
  wallet: w,
  connectedGoals,
  deleteDisabled,
  onEdit,
  onDelete,
  onLinkGoals,
}) => {
  const { t, formatCurrency } = useI18n();
  const navigate = useNavigate();

  return (
    <Card className="space-y-3 p-4 flex flex-col justify-between hover:border-primary/50 transition-colors">
      <div className="space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted text-muted-foreground">
              <WalletTypeIcon type={w.type} />
            </div>
            <div>
              <h3 className="font-semibold text-sm">{w.name}</h3>
              <span className="text-xs text-muted-foreground font-mono block">
                {w.accountNumber || w.account_number || t("wallets.noAccountNumber")}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
              {w.type}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(w);
              }}
              aria-label={t("wallets.editAria", { name: w.name })}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              disabled={deleteDisabled}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(w.id);
              }}
              aria-label={t("wallets.deleteAria", { name: w.name })}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="pt-2 border-t flex justify-between items-baseline">
          <span className="text-xs text-muted-foreground">{t("wallets.balance")}</span>
          <span className="text-base font-bold">{formatCurrency(w.balance, w.currency)}</span>
        </div>
      </div>

      {/* Connected Goals Section */}
      <div className="pt-2 border-t space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground font-medium">{t("wallets.connectedGoals")}</span>
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[11px] px-2 gap-1"
            onClick={(e) => {
              e.stopPropagation();
              onLinkGoals(w);
            }}
            aria-label={t("wallets.linkAria", { name: w.name })}
          >
            <Target className="h-3 w-3" /> {t("wallets.linkGoals")}
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {connectedGoals.length === 0 ? (
            <span className="text-xs text-muted-foreground italic">{t("wallets.noConnectedGoals")}</span>
          ) : (
            connectedGoals.map((g) => (
              <Badge key={g.id} variant="secondary" className="text-[10px] gap-1 px-1.5 py-0 font-normal">
                <span>{g.icon || "🎯"}</span>
                <span>{g.name}</span>
              </Badge>
            ))
          )}
        </div>
      </div>

      {/* View Wallet Detail Link */}
      <div className="pt-2 border-t">
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-xs justify-between h-7 px-2 hover:bg-muted text-primary"
          onClick={() => navigate(`/wallets/${w.id}`)}
        >
          <span>{t("wallets.viewHistory")}</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </Card>
  );
};
