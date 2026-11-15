import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useUpdateDebt } from "../query/queries";
import { makeEditDebtSchema, type EditDebtValues } from "../validation/debt-schemas";
import type { Debt } from "../types";
import { errorText } from "./debt-utils";

/** Edit dialog: descriptive fields only; amounts change through payments. */
export function useEditDebtForm() {
  const { t } = useI18n();
  const updateDebtMutation = useUpdateDebt();
  const run = useSingleFlight();
  const schema = useMemo(() => makeEditDebtSchema(t), [t]);

  const [editing, setEditing] = useState<Debt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<EditDebtValues>({
    resolver: zodResolver(schema),
    defaultValues: { person_name: "", due_date: "", notes: "" },
  });

  const open = (d: Debt) => {
    setError(null);
    form.reset({ person_name: d.person_name, due_date: d.due_date, notes: d.notes || "" });
    setEditing(d);
  };

  const close = () => setEditing(null);

  const onSubmit = (values: EditDebtValues) =>
    run(async () => {
      if (!editing) return;
      setError(null);
      try {
        await updateDebtMutation.mutateAsync({
          id: editing.id,
          debt: { person_name: values.person_name, due_date: values.due_date, notes: values.notes.trim() },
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
    isPending: updateDebtMutation.isPending || form.formState.isSubmitting,
  };
}
