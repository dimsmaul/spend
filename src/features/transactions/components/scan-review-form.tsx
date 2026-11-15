import React from "react";
import { Controller } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { ScannedReceipt } from "../receipt";
import type { useScanReviewForm } from "../hooks/use-scan-review-form";
import { CategoryWalletRow } from "./category-wallet-row";
import { GoalAllocationSelect } from "./goal-allocation-select";
import { ScanResultDetails } from "./scan-result-details";

interface ScanReviewFormProps {
  state: ReturnType<typeof useScanReviewForm>;
  result: ScannedReceipt;
  wallets: Wallet[];
}

const labelClass = "text-xs font-medium text-muted-foreground";

export const ScanReviewForm: React.FC<ScanReviewFormProps> = ({ state, result, wallets }) => {
  const { t } = useI18n();
  const { form, onSubmit, onInvalid } = state;

  return (
    <div className="space-y-4">
      {/* Result Header Badge */}
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-muted-foreground">{t("transactions.resultHeader")}</span>
        {result.provider && (
          <Badge variant="secondary" className="text-[10px] font-normal">
            {result.provider}
          </Badge>
        )}
      </div>

      {/* Editable Review Form */}
      <form
        id="scan-review-form"
        onSubmit={form.handleSubmit(onSubmit, onInvalid)}
        className="space-y-3 border rounded-lg p-3.5 bg-card"
      >
        <FieldGroup className="gap-3">
          <Controller
            name="store_name"
            control={form.control}
            render={({ field }) => (
              <Field className="gap-1">
                <FieldLabel htmlFor="scan-store-name" className={labelClass}>{t("transactions.storeName")}</FieldLabel>
                <Input
                  {...field}
                  id="scan-store-name"
                  placeholder={t("transactions.storePlaceholder")}
                  className="font-medium"
                />
              </Field>
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            <Controller
              name="total"
              control={form.control}
              render={({ field }) => (
                <Field className="gap-1">
                  <FieldLabel htmlFor="scan-total" className={labelClass}>{t("transactions.totalAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="scan-total"
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    className="font-bold"
                  />
                </Field>
              )}
            />
            <Controller
              name="date"
              control={form.control}
              render={({ field }) => (
                <Field className="gap-1">
                  <FieldLabel htmlFor="scan-date" className={labelClass}>{t("transactions.txDate")}</FieldLabel>
                  <DatePicker
                    id="scan-date"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("transactions.pickTxDate")}
                  />
                </Field>
              )}
            />
          </div>

          <CategoryWalletRow
            form={form}
            wallets={wallets}
            walletId={state.walletId}
            onWalletChange={state.onWalletChange}
            walletAriaLabel={t("transactions.walletAriaScan")}
          />

          {/* Optional Goal Selector for Scan */}
          <Controller
            name="goal_id"
            control={form.control}
            render={({ field }) => (
              <GoalAllocationSelect
                goals={state.availableGoals}
                value={field.value}
                onChange={field.onChange}
                testId="scan-goal-select-trigger"
                ariaLabel={t("transactions.goalAriaScan")}
                hint={t("transactions.goalHintScan")}
              />
            )}
          />

          <ScanResultDetails
            result={result}
            showRawOcr={state.showRawOcr}
            onToggleRawOcr={() => state.setShowRawOcr(!state.showRawOcr)}
          />
        </FieldGroup>
      </form>
    </div>
  );
};
