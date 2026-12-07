import React from "react";
import { useI18n } from "@/i18n";
import { skipCounts, useBulkEdit, type BulkPlan, type BulkSkipReason } from "@/features/transactions";
import { useWallets } from "@/features/wallets/query/queries";
import type { Transaction, Wallet } from "@/types";
import type { BulkRequest } from "../domain/actions";
import { toEngine } from "../domain/bulk";

/** Shown rows; the rest is counted. */
const SHOWN = 20;

/** What the edit changes on a row, as "old → new" per field. */
function diff(before: Transaction, after: Transaction | null) {
  if (!after) return "";
  return (["category", "wallet_name", "description"] as const)
    .filter((field) => (before[field] ?? "") !== (after[field] ?? ""))
    .map((field) => `${before[field] || "-"} → ${after[field] || "-"}`)
    .join("; ");
}

interface Props {
  bulk: BulkRequest;
  /** The card's frame, with Confirm when a plan can be applied. */
  shell: (body: React.ReactNode, onConfirm?: () => void) => React.ReactElement;
  onConfirm: (plan: BulkPlan) => void;
}

/**
 * A bulk edit's preview from the engine: which rows change and how (for transfers: merged with their
 * other half, or converted), and which are skipped and why.
 * The plan shown is the one applied on Confirm.
 */
export const BulkProposal: React.FC<Props> = ({ bulk, shell, onConfirm }) => {
  const { t } = useI18n();
  const engine = useBulkEdit();
  const wallets = useWallets();
  if (!engine.ready || wallets.isLoading) return shell(<p className="text-muted-foreground">{t("common.loading")}</p>);
  if (wallets.isError) return shell(<p className="text-destructive">{t("common.loadFailed")}</p>);

  const request = toEngine(bulk, wallets.data ?? []);
  if (!request.ok) return shell(<p className="text-destructive">{t(request.error, request.params)}</p>);
  let plan: BulkPlan;
  try {
    plan = engine.plan(request.selector, request.patch);
  } catch (err) {
    return shell(<p className="text-destructive">{t(err instanceof Error ? err.message : "advisor.action.invalid")}</p>);
  }

  const skips = Object.entries(skipCounts(plan)) as [BulkSkipReason, number][];
  const toTransfer = plan.patch.kind === "toTransfer";
  const name = (id?: string | null) => (wallets.data ?? []).find((w: Wallet) => w.id === id)?.name ?? "-";
  const byId = new Map(plan.changes.map((c) => [c.id, c.before]));
  // A merge is two changes: the row that becomes the transfer, and its other half, which is deleted.
  const what = ({ before, after, mergedWith, mergedInto }: BulkPlan["changes"][number]) => {
    if (!toTransfer) return diff(before, after);
    if (mergedInto) return t("advisor.action.bulkDeleted");
    const ends = { from: name(after?.wallet_id), to: name(after?.to_wallet_id) };
    if (!mergedWith) return t("advisor.action.bulkConverted", ends);
    const other = byId.get(mergedWith);
    return t("advisor.action.bulkMerged", { ...ends, other: other?.description || other?.category || "-", wallet: name(other?.wallet_id) });
  };
  const summary = toTransfer
    ? t("advisor.action.bulkTransferSummary", {
        selected: String(plan.selected),
        merges: String(plan.changes.filter((c) => c.mergedWith).length),
        converts: String(plan.changes.filter((c) => c.params?.type === "TRANSFER" && !c.mergedWith).length),
      })
    : t("advisor.action.bulkSummary", { selected: String(plan.selected), count: String(plan.changes.length) });
  const body = (
    <>
      <p>{summary}</p>
      {plan.changes.length > 0 && (
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {plan.changes.slice(0, SHOWN).map((change) => (
            <li key={change.id}>
              <span className="text-muted-foreground">{change.before.date}</span> {change.before.description || change.before.category}: {what(change)}
            </li>
          ))}
          {plan.changes.length > SHOWN && (
            <li className="text-muted-foreground">{t("advisor.action.bulkMore", { count: String(plan.changes.length - SHOWN) })}</li>
          )}
        </ul>
      )}
      {skips.map(([reason, count]) => (
        <p key={reason} className="text-xs text-muted-foreground">
          {t(`transactions.bulk.skip.${reason}`, { count: String(count) })}
        </p>
      ))}
      {plan.changes.length === 0 && <p className="text-destructive">{t("transactions.bulk.nothing")}</p>}
    </>
  );
  return shell(body, plan.changes.length ? () => onConfirm(plan) : undefined);
};
