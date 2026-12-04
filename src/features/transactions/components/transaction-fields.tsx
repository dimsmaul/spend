import React from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TransactionTypeToggle } from "@/components/transaction-type-toggle";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { useCurrencyStore } from "@/stores/currencyStore";
import type { Goal, Wallet } from "@/types";
import type { EditTransactionValues } from "../validation/transaction-schemas";
import { CategoryWalletRow } from "./category-wallet-row";
import { GoalAllocationSelect } from "./goal-allocation-select";

export interface TransactionFieldsState {
  form: UseFormReturn<EditTransactionValues>;
  walletId: string;
  availableGoals: Goal[];
  onWalletChange: (walletId: string) => void;
  setCalculatorOpen: (open: boolean) => void;
}

interface TransactionFieldsProps {
  state: TransactionFieldsState;
  wallets: Wallet[];
  /** "create" and "edit" differ only in ids / aria-labels / test ids */
  variant: "create" | "edit";
}

const labelClass = "text-xs font-medium text-muted-foreground";

export const TransactionFields: React.FC<TransactionFieldsProps> = ({ state, wallets, variant }) => {
  const { t } = useI18n();
  const { form } = state;
  const isEdit = variant === "edit";
  const idp = `${variant}-tx`;
  const type = useWatch({ control: form.control, name: "type" });
  const base = useCurrencyStore((s) => s.base);
  // The amount is in the chosen wallet's currency.
  const currency = wallets.find((w) => w.id === state.walletId)?.currency || base;

  return (
    <FieldGroup className="gap-3.5">
      <Controller
        name="type"
        control={form.control}
        render={({ field }) => (
          <TransactionTypeToggle value={field.value} onChange={field.onChange} />
        )}
      />

      <Controller
        name="amount"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid} className="gap-1">
            <FieldLabel htmlFor={`${idp}-amount`} className={labelClass}>{t("transactions.amountRp", { currency })}</FieldLabel>
            <div className="flex items-center gap-2">
              <Input
                {...field}
                id={`${idp}-amount`}
                type="number"
                step="any"
                aria-invalid={fieldState.invalid}
                placeholder={t("transactions.amountPlaceholder")}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => state.setCalculatorOpen(true)}
                title={t("transactions.openCalculator")}
                className="shrink-0"
              >
                <Calculator className="h-4 w-4" />
              </Button>
            </div>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="description"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid} className="gap-1">
            <FieldLabel htmlFor={`${idp}-description`} className={labelClass}>{t("common.description")}</FieldLabel>
            <Input
              {...field}
              id={`${idp}-description`}
              aria-invalid={fieldState.invalid}
              placeholder={t("transactions.descPlaceholder")}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="date"
        control={form.control}
        render={({ field }) => (
          <Field className="gap-1">
            <FieldLabel htmlFor={`${idp}-date`} className={labelClass}>{t("transactions.txDate")}</FieldLabel>
            <DatePicker
              id={`${idp}-date`}
              value={field.value}
              onChange={field.onChange}
              placeholder={t("transactions.pickTxDate")}
            />
          </Field>
        )}
      />

      <CategoryWalletRow
        form={form}
        wallets={wallets}
        walletId={state.walletId}
        onWalletChange={state.onWalletChange}
        categoryAriaLabel={isEdit ? t("transactions.editCategoryAria") : undefined}
        walletAriaLabel={isEdit ? t("transactions.editWalletAria") : t("transactions.walletSource")}
      />

      {type === "EXPENSE" && (
        <Controller
          name="goal_id"
          control={form.control}
          render={({ field }) => (
            <GoalAllocationSelect
              goals={state.availableGoals}
              value={field.value}
              onChange={field.onChange}
              testId={isEdit ? "edit-goal-select-trigger" : "manual-goal-select-trigger"}
              ariaLabel={isEdit ? t("transactions.editGoalAria") : t("transactions.goalAriaManual")}
              hint={t("transactions.goalHintExpense")}
            />
          )}
        />
      )}
    </FieldGroup>
  );
};
