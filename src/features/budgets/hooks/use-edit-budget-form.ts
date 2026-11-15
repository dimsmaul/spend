import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useUpdateBudget } from "../query/queries";
import { makeBudgetSchema, type BudgetValues } from "../validation/budget-schemas";
import { errorText } from "./budget-utils";

export interface EditableBudget {
  id: string;
  category: string;
  target: number;
  category_ids?: string[];
}

export function useEditBudgetForm() {
  const { t } = useI18n();
  const updateBudgetMutation = useUpdateBudget();
  const run = useSingleFlight();
  const schema = useMemo(() => makeBudgetSchema(t), [t]);

  const [editing, setEditing] = useState<EditableBudget | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<BudgetValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: "", target: "", category_ids: [] },
  });

  const open = (b: EditableBudget) => {
    setError(null);
    form.reset({ category: b.category, target: b.target.toString(), category_ids: b.category_ids ?? [] });
    setEditing(b);
  };

  const close = () => setEditing(null);

  const onSubmit = (values: BudgetValues) =>
    run(async () => {
      if (!editing) return;
      setError(null);
      try {
        await updateBudgetMutation.mutateAsync({
          id: editing.id,
          budget: {
            category: values.category,
            target_amount: parseInt(values.target, 10),
            category_ids: values.category_ids,
          },
        });
      } catch (err) {
        setError(errorText(t, err));
        return;
      }
      setEditing(null);
    });

  return {
    form,
    onSubmit,
    editing,
    open,
    close,
    error,
    isPending: updateBudgetMutation.isPending || form.formState.isSubmitting,
  };
}
