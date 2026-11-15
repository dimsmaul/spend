import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { AuthorizedUser } from "@/types";
import { useUpdateUser } from "../query/queries";
import { makeEditUserSchema, type EditUserValues } from "../validation/edit-user-schemas";

/** Edit dialog: name, role and access status; the email is read-only. */
export function useEditUserForm() {
  const { t } = useI18n();
  const updateUserMutation = useUpdateUser();
  const schema = useMemo(() => makeEditUserSchema(t), [t]);
  const run = useSingleFlight();

  const [editing, setEditing] = useState<AuthorizedUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<EditUserValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", role: "member", status: "active" },
  });

  const open = (u: AuthorizedUser) => {
    setError(null);
    form.reset({ name: u.name, email: u.email, role: u.role, status: u.status });
    setEditing(u);
  };

  const close = () => setEditing(null);

  const onSubmit = async (values: EditUserValues) => {
    if (!editing) return;
    setError(null);
    try {
      const result = await updateUserMutation.mutateAsync({
        id: editing.id || editing.email,
        changes: { name: values.name, email: values.email, role: values.role, status: values.status },
      });
      if (result.error) {
        setError(t(result.error.message));
        return;
      }
    } catch (err) {
      setError(t(err instanceof Error ? err.message : "common.somethingWrong"));
      return;
    }
    setEditing(null);
  };

  return {
    form,
    onSubmit: (values: EditUserValues) => run(() => onSubmit(values)),
    editing,
    open,
    close,
    error,
    isPending: updateUserMutation.isPending || form.formState.isSubmitting,
  };
}
