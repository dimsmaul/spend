import React, { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/confirm-provider";
import { useReceiptPhoto } from "@/features/bots";
import { useCategories } from "@/features/categories";
import { STANDARD_CATEGORIES } from "@/features/transactions/receipt";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n";
import type { Wallet } from "@/types";
import { useApproveInboxItem, useDiscardInboxItem } from "../query/queries";
import type { InboxItem } from "../types";

/** The photo sent to a bot, to check the draft against. It is kept for seven days. */
const ReceiptPhoto: React.FC<{ path: string }> = ({ path }) => {
  const { t } = useI18n();
  const photo = useReceiptPhoto(path);
  if (photo.isLoading) return <Skeleton className="h-64 w-full" />;
  if (photo.error) return <p className="text-sm text-muted-foreground">{t(photo.error.message)}</p>;
  return (
    <a href={photo.data} target="_blank" rel="noreferrer noopener" className="block">
      <img src={photo.data} alt={t("inbox.review.photo")} className="max-h-72 w-full rounded-md bg-muted object-contain" />
    </a>
  );
};

/** Check a draft and fix its wallet and category before it is recorded (mobile's draft screen). */
export const InboxReviewDialog: React.FC<{
  item: InboxItem | null;
  wallets: Wallet[];
  onClose: () => void;
}> = ({ item, wallets, onClose }) => (
  <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="sm:max-w-md">
      {/* Keyed, so each draft starts from its own wallet and category. */}
      {item && <Review key={item.id} item={item} wallets={wallets} onClose={onClose} />}
    </DialogContent>
  </Dialog>
);

const Review: React.FC<{ item: InboxItem; wallets: Wallet[]; onClose: () => void }> = ({ item, wallets, onClose }) => {
  const { t, formatCurrency } = useI18n();
  const confirm = useConfirm();
  const run = useSingleFlight();
  const approve = useApproveInboxItem();
  const discard = useDiscardInboxItem();
  const { data: stored = [] } = useCategories();
  const [walletId, setWalletId] = useState(() => (wallets.some((w) => w.id === item.wallet_id) ? item.wallet_id! : ""));
  const [category, setCategory] = useState(item.category || "Lainnya");
  const [error, setError] = useState<string | null>(null);
  const names: string[] = stored.length > 0 ? stored.map((c) => c.name) : [...STANDARD_CATEGORIES];
  const options = names.includes(category) ? names : [category, ...names];
  const busy = approve.isPending || discard.isPending;

  const attempt = (action: () => Promise<void>) =>
    run(async () => {
      setError(null);
      try {
        await action();
      } catch (err) {
        setError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
      }
    });

  const onApprove = () =>
    attempt(async () => {
      if (!walletId) throw new Error("inbox.review.walletRequired");
      await approve.mutateAsync({ item, walletId, category, type: item.type });
      onClose();
    });

  const onDiscard = () =>
    attempt(async () => {
      if (!(await confirm(t("inbox.review.discardConfirm"), { confirmLabel: t("inbox.review.discard") }))) return;
      await discard.mutateAsync(item.id);
      onClose();
    });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("inbox.review.title")}</DialogTitle>
        <DialogDescription>
          {item.description} · {item.type === "INCOME" ? "+" : ""}
          {formatCurrency(item.amount)} · {item.date}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {item.date_guessed && (
          <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t("inbox.review.dateGuessed")}
          </p>
        )}
        {item.photo && <ReceiptPhoto path={item.photo} />}

        <div className="grid grid-cols-2 gap-3">
          <Field className="gap-1">
            <FieldLabel className="text-xs font-medium text-muted-foreground">{t("common.category")}</FieldLabel>
            <Select value={category} onValueChange={(v) => v && setCategory(v)}>
              <SelectTrigger aria-label={t("common.category")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field className="gap-1">
            <FieldLabel className="text-xs font-medium text-muted-foreground">{t("common.wallet")}</FieldLabel>
            <Select value={walletId || null} onValueChange={(v) => v && setWalletId(v)}>
              <SelectTrigger aria-label={t("common.wallet")}>
                <SelectValue placeholder={t("common.selectWallet")}>
                  {(id: string | null) => wallets.find((w) => w.id === id)?.name ?? t("common.selectWallet")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {wallets.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{t("inbox.review.note")}</p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={onDiscard}>
          {t("inbox.review.discard")}
        </Button>
        <Button type="button" disabled={busy} onClick={onApprove}>
          {approve.isPending && <Loader2 className="animate-spin" data-icon="inline-start" />}
          {t("inbox.approve")}
        </Button>
      </DialogFooter>
    </>
  );
};
