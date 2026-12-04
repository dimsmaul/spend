import React from "react";
import { useI18n } from "@/i18n";
import { skipCounts, useBulkEdit, type BulkPlan, type BulkSkipReason } from "@/features/transactions";
import { useWallets } from "@/features/wallets/query/queries";
import type { Transaction } from "@/types";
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
 * A bulk edit's preview from the engine: which rows change and how, and which are skipped and why.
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
  const body = (
    <>
      <p>{t("advisor.action.bulkSummary", { selected: String(plan.selected), count: String(plan.changes.length) })}</p>
      {plan.changes.length > 0 && (
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {plan.changes.slice(0, SHOWN).map(({ id, before, after }) => (
            <li key={id}>
              <span className="text-muted-foreground">{before.date}</span> {before.description || before.category}: {diff(before, after)}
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
