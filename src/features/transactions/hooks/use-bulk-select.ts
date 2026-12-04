import { useState } from "react";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import type { BulkPatch, BulkPlan } from "../domain/bulk-plan";
import { useBulkEdit } from "./use-bulk-edit";

export type BulkAction = "category" | "wallet" | "date" | "rules" | "delete";

function patchFor(action: BulkAction, value: string): BulkPatch | null {
  if (action === "rules") return { kind: "applyRules" };
  if (action === "delete") return { kind: "delete" };
  if (!value) return null;
  if (action === "category") return { kind: "set", category: value };
  if (action === "wallet") return { kind: "set", wallet_id: value };
  return { kind: "set", date: value };
}

/**
 * Select mode on the transactions list. `shown` is what the filters show (every page, not only the rows
 * loaded so far): the selection never covers a hidden transaction.
 */
export function useBulkSelect(shown: Transaction[]) {
  const { t } = useI18n();
  const bulk = useBulkEdit();
  const [active, setActive] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const selectedIds = shown.filter((tx) => picked.has(tx.id)).map((tx) => tx.id);

  const toggle = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  const clear = () => setPicked(new Set());

  // The confirm dialog: an action, its value (category / wallet / date), and the plan it would run.
  const [action, setAction] = useState<BulkAction | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const patch = action ? patchFor(action, value) : null;
  let plan: BulkPlan | null = null;
  let planError: string | null = null;
  if (patch && bulk.ready) {
    try {
      plan = bulk.plan({ ids: selectedIds }, patch);
    } catch (err) {
      planError = t(err instanceof Error ? err.message : "common.somethingWrong");
    }
  }

  const open = (next: BulkAction) => {
    setAction(next);
    setValue("");
    setError(null);
  };
  const close = () => {
    if (bulk.isApplying) return;
    setAction(null);
    setError(null);
  };

  const apply = async () => {
    if (!plan || plan.changes.length === 0 || bulk.isApplying) return;
    setError(null);
    setProgress({ done: 0, total: plan.changes.length });
    const result = await bulk.apply(plan, (done, total) => setProgress({ done, total }));
    setProgress(null);
    if (!result.error) {
      setAction(null);
      clear();
      return;
    }
    const reason = t(result.error.message);
    const lines = [
      plan.patch.kind === "delete"
        ? t("transactions.bulk.failedDelete", { count: result.applied.length, error: reason })
        : t("transactions.bulk.failedUpdate", { error: reason }),
    ];
    if (result.rollbackFailed.length) lines.push(t("transactions.bulk.rollbackFailed", { count: result.rollbackFailed.length }));
    setError(lines.join(" "));
    // Deleted rows are gone: keep only what is still there selected.
    toggle(result.applied, false);
  };

  return {
    active,
    start: () => setActive(true),
    stop: () => {
      setActive(false);
      clear();
    },
    selectedIds,
    isSelected: (id: string) => picked.has(id),
    toggle,
    clear,
    shownIds: shown.map((tx) => tx.id),
    action,
    value,
    setValue,
    plan,
    planError,
    error,
    progress,
    applying: bulk.isApplying,
    open,
    close,
    apply,
  };
}

export type BulkSelectState = ReturnType<typeof useBulkSelect>;
