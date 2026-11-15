import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useUpdateProfile } from "../query/queries";
import { pinSchema, type PinValues } from "../validation/pin-schemas";

export function usePinForm(onSaved: () => void) {
  const { t } = useI18n();
  const updateProfileMutation = useUpdateProfile();
  const run = useSingleFlight();

  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<PinValues>({
    resolver: zodResolver(pinSchema),
    defaultValues: { pin: "" },
  });

  const open = () => {
    form.reset({ pin: "" });
    setOpen(true);
  };

  const onSubmit = async () => {
    setError(null);
    try {
      await updateProfileMutation.mutateAsync({ pin_enabled: true });
    } catch (err) {
      setError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
      return;
    }
    onSaved();
    setOpen(false);
    form.reset({ pin: "" });
  };

  const pin = form.watch("pin");

  const isPending = updateProfileMutation.isPending || form.formState.isSubmitting;

  return {
    form,
    onSubmit: () => run(onSubmit),
    isOpen,
    setOpen,
    open,
    error,
    isPending,
    canSubmit: pin.length === 4 && !isPending,
  };
}
