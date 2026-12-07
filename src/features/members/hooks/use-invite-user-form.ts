import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { AuthorizedUser } from "@/types";
import { useInviteUser } from "../query/queries";
import { isValidEmail } from "../query/users";
import { makeInviteSchema, type InviteValues } from "../validation/invite-schemas";

interface UseInviteUserFormProps {
  onOpenChange: (open: boolean) => void;
  onSuccess?: (user?: AuthorizedUser) => void;
}

export function useInviteUserForm({ onOpenChange, onSuccess }: UseInviteUserFormProps) {
  const { t } = useI18n();
  const schema = useMemo(() => makeInviteSchema(t), [t]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successFeedback, setSuccessFeedback] = useState<string | null>(null);

  const inviteMutation = useInviteUser();
  const run = useSingleFlight();

  const form = useForm<InviteValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", role: "member" },
  });
  const isLoading = inviteMutation.isPending || form.formState.isSubmitting;

  const handleClose = (newOpen: boolean) => {
    if (!isLoading) {
      if (!newOpen) {
        form.reset({ email: "", role: "member" });
        setErrorMessage(null);
        setSuccessFeedback(null);
      }
      onOpenChange(newOpen);
    }
  };

  const onInvalid = (errors: FieldErrors<InviteValues>) => {
    setErrorMessage(errors.email?.message ?? null);
  };

  const onSubmit = async (values: InviteValues) => {
    setErrorMessage(null);
    setSuccessFeedback(null);

    try {
      const result = await inviteMutation.mutateAsync({
        email: values.email.trim(),
        role: values.role,
      });

      if (result.error) {
        setErrorMessage(t(result.error.message));
        return;
      }

      setSuccessFeedback(t("members.inviteSuccess", { email: values.email.trim() }));
      onSuccess?.(result.user);

      // Auto close after brief notification
      setTimeout(() => {
        handleClose(false);
      }, 900);
    } catch (err: any) {
      setErrorMessage(t(err?.message || "members.inviteFailed"));
    }
  };

  const email = form.watch("email");
  const clearError = () => {
    if (errorMessage) setErrorMessage(null);
  };

  return {
    form,
    onSubmit: (values: InviteValues) => run(() => onSubmit(values)),
    onInvalid,
    handleClose,
    clearError,
    errorMessage,
    successFeedback,
    isLoading,
    isEmailValid: isValidEmail(email),
  };
}
