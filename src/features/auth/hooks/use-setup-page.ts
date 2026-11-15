import { useMemo, useState, type FormEvent } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useNavigate } from "react-router-dom";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n";
import { createPermanentAdmin, isSystemInitialized } from "../query/bootstrap";
import { makeSetupSchema, type SetupValues } from "../validation/auth-schemas";

export function useSetupPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user, signIn, signOut } = useAuth();
  const schema = useMemo(() => makeSetupSchema(t), [t]);

  const [isLoading, setIsLoading] = useState(false);
  const run = useSingleFlight();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<SetupValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  const isBootstrapSession = Boolean(user?.user_metadata?.is_bootstrap);

  // If system is already initialized and user is not in bootstrap mode, lock out
  // If not in bootstrap session and unauthenticated, redirect to login
  const redirectTo: string | null =
    isSystemInitialized() && !isBootstrapSession
      ? user
        ? "/"
        : "/login"
      : !user && !isBootstrapSession
        ? "/login"
        : null;

  const onSubmit = async (values: SetupValues) => {
    setErrorMsg(null);
    const trimmedEmail = values.email.trim();
    const password = values.password;

    setIsLoading(true);

    try {
      const { error } = await createPermanentAdmin({
        name: values.name.trim() || trimmedEmail.split("@")[0],
        email: trimmedEmail,
        password,
      });

      if (error) {
        setIsLoading(false);
        setErrorMsg(error.message || t("setup.createFailed"));
        return;
      }

      // End temporary bootstrap session and log in as the newly created permanent admin
      await signOut();
      const { error: loginErr } = await signIn(trimmedEmail, password);
      setIsLoading(false);

      if (!loginErr) {
        navigate("/", { replace: true });
      } else {
        navigate("/login", {
          replace: true,
          state: {
            success: t("setup.success"),
          },
        });
      }
    } catch (err: any) {
      setIsLoading(false);
      setErrorMsg(err?.message || t("setup.processError"));
    }
  };

  // Validation messages appear in the same alert box as API errors (first failing rule only).
  const onInvalid = (errors: FieldErrors<SetupValues>) =>
    setErrorMsg(errors.email?.message ?? errors.password?.message ?? errors.confirmPassword?.message ?? null);

  const submit = (e: FormEvent) => {
    setErrorMsg(null);
    return form.handleSubmit((values) => run(() => onSubmit(values)), onInvalid)(e);
  };

  return { form, submit, isLoading, errorMsg, redirectTo };
}
