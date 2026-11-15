import { useState } from "react";
import type { Goal, Wallet } from "@/types";
import { useScanPipeline } from "./use-scan-pipeline";
import { useScanReviewForm } from "./use-scan-review-form";

/** Scan-receipt dialog view-model: open state + scan pipeline + review form. */
export function useScanReceipt(wallets: Wallet[], goals: Goal[], initialOpen: boolean) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [scanError, setScanError] = useState<string | null>(null);

  const review = useScanReviewForm({
    wallets,
    goals,
    scanError,
    setScanError,
    onSaved: () => {
      setIsOpen(false);
      reset();
    },
  });
  const pipeline = useScanPipeline({ setScanError, onResult: review.fill });

  const reset = () => {
    pipeline.resetPipeline();
    review.clear();
  };

  const setOpen = (open: boolean) => {
    setIsOpen(open);
    if (!open) reset();
  };

  return { isOpen, setOpen, open: () => setIsOpen(true), scanError, reset, pipeline, review };
}
