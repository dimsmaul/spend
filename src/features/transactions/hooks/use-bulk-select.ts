import { useState } from "react";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import type { BulkPatch, BulkPlan } from "../domain/bulk-plan";
import { useBulkEdit } from "./use-bulk-edit";

export type BulkAction = "category" | "wallet" | "date" | "rules" | "transfer" | "delete";

function patchFor(action: BulkAction, value: string, fee: string): BulkPatch | null {
  if (action === "rules") return { kind: "applyRules" };
  if (action === "delete") return { kind: "delete" };
  if (!value) return null;
  if (action === "category") return { kind: "set", category: value };
  if (action === "wallet") return { kind: "set", wallet_id: value };
  if (action === "transfer") return { kind: "toTransfer", wallet_id: value, admin_fee: fee ? Number(fee) : 0 };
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
  const [fee, setFee] = useState("");

  const patch = action ? patchFor(action, value, fee) : null;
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
    setFee("");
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
    // One database call, all or nothing: on failure nothing changed and the selection stays.
    const result = await bulk.apply(plan);
    if (result.error) {
      setError(t("transactions.bulk.failed", { error: t(result.error.message) }));
      return;
    }
    setAction(null);
    clear();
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
    fee,
    setFee,
    plan,
    planError,
    error,
    applying: bulk.isApplying,
    open,
    close,
    apply,
  };
}

export type BulkSelectState = ReturnType<typeof useBulkSelect>;
