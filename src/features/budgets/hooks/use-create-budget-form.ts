import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useCreateBudget } from "../query/queries";
import { makeBudgetSchema, type BudgetValues } from "../validation/budget-schemas";
import { errorText } from "./budget-utils";

const emptyValues: BudgetValues = { category: "", target: "", category_ids: [] };

export function useCreateBudgetForm(period: string) {
  const { t } = useI18n();
  const createBudgetMutation = useCreateBudget();
  const run = useSingleFlight();
  const schema = useMemo(() => makeBudgetSchema(t), [t]);

  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<BudgetValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  });

  const open = () => {
    setError(null);
    form.reset(emptyValues);
    setOpen(true);
  };

  const onSubmit = (values: BudgetValues) =>
    run(async () => {
      setError(null);
      try {
        await createBudgetMutation.mutateAsync({
          category: values.category,
          target_amount: parseInt(values.target, 10),
          spent_amount: 0,
          period,
          category_ids: values.category_ids,
        });
      } catch (err) {
        setError(errorText(t, err));
        return;
      }
      form.reset(emptyValues);
      setOpen(false);
    });

  return {
    form,
    onSubmit,
    isOpen,
    setOpen,
    open,
    error,
    isPending: createBudgetMutation.isPending || form.formState.isSubmitting,
  };
}
