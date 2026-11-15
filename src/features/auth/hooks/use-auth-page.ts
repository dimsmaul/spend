import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useNavigate, useLocation } from "react-router-dom";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n";
import { sanitizeRedirectPath } from "@/lib/utils";
import {
  resetPasswordForEmail as apiResetPasswordForEmail,
  updatePassword as apiUpdatePassword,
} from "../query/auth";
import {
  loginSchema,
  makeForgotSchema,
  makeResetSchema,
  type ForgotValues,
  type LoginValues,
  type ResetValues,
} from "../validation/auth-schemas";

export type AuthView = "login" | "forgot_password" | "reset_password";

interface AuthLocationState {
  error?: string;
  success?: string;
  notice?: string;
  from?: unknown;
}

export function useAuthPage(propMode?: "login" | "forgot" | "reset") {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const { t } = useI18n();
  const {
    signIn,
    signOut,
    resetPasswordForEmail: authResetPassword,
    updatePassword: authUpdatePassword,
    user,
    isLoading: isAuthLoading,
  } = useAuth();
  const state = location.state as AuthLocationState | null;

  const getInitialView = (): AuthView => {
    if (propMode === "reset") return "reset_password";
    if (propMode === "forgot") return "forgot_password";
    const queryMode = searchParams.get("mode");
    const queryType = searchParams.get("type");
    if (
      location.pathname === "/reset-password" ||
      queryMode === "reset" ||
      queryType === "recovery"
    ) {
      return "reset_password";
    }
    if (location.pathname === "/forgot-password" || queryMode === "forgot") {
      return "forgot_password";
    }
    return "login";
  };

  const forgotSchema = useMemo(() => makeForgotSchema(t), [t]);
  const resetSchema = useMemo(() => makeResetSchema(t), [t]);

  const initialEmail = searchParams.get("email") || "";
  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: initialEmail, password: "" },
  });
  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: initialEmail },
  });
  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const [view, setView] = useState<AuthView>(getInitialView);
  const [isLoading, setIsLoading] = useState(false);
  const run = useSingleFlight();

  useEffect(() => {
    setView(getInitialView());
    const paramEmail = searchParams.get("email");
    if (paramEmail) {
      loginForm.setValue("email", paramEmail);
      forgotForm.setValue("email", paramEmail);
    }
  }, [propMode, location.pathname, location.search]);

  const [errorMsg, setErrorMsg] = useState<string | null>(
    state?.error ||
      (state?.notice === "registration_disabled" ? t("auth.registrationDisabled") : null)
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(state?.success || null);

  const clearMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const getRedirectPath = () => {
    const queryRedirect =
      searchParams.get("from") ||
      searchParams.get("redirect") ||
      searchParams.get("returnTo") ||
      searchParams.get("next");
    const target = state?.from || queryRedirect;
    return sanitizeRedirectPath(target);
  };

  // What the view must render instead of the forms (public registration paths, loading, already signed in).
  const gate: { type: "none" } | { type: "loading" } | { type: "redirect"; to: string; replace: true; state?: unknown } =
    location.pathname === "/register" || location.pathname === "/signup"
      ? { type: "redirect", to: `/login${location.search}`, replace: true, state: location.state }
      : isAuthLoading
        ? { type: "loading" }
        : user && view !== "reset_password"
          ? { type: "redirect", to: user.user_metadata?.is_bootstrap ? "/setup" : getRedirectPath(), replace: true }
          : { type: "none" };

  const switchView = (next: AuthView) => {
    // The email field is shared between the login and the "forgot password" forms.
    if (view === "login" && next === "forgot_password") {
      forgotForm.setValue("email", loginForm.getValues("email"));
    }
    if (view === "forgot_password" && next === "login") {
      loginForm.setValue("email", forgotForm.getValues("email"));
    }
    setView(next);
  };

  const goForgot = () => {
    clearMessages();
    switchView("forgot_password");
  };

  const backToLoginFromForgot = () => {
    clearMessages();
    switchView("login");
    navigate("/login", { replace: true });
  };

  const backToLoginFromReset = () =>
    run(async () => {
      clearMessages();
      if (user && signOut) {
        await signOut();
      }
      switchView("login");
      navigate("/login", { replace: true });
    });

  const onLogin = async (values: LoginValues) => {
    setIsLoading(true);
    clearMessages();

    const { error, isBootstrap } = await signIn(values.email, values.password);
    setIsLoading(false);

    if (error) {
      setErrorMsg(error.message || t("auth.signInFailed"));
    } else if (isBootstrap) {
      navigate("/setup", { replace: true });
    } else {
      navigate(getRedirectPath(), { replace: true });
    }
  };

  const onResetRequest = async (values: ForgotValues) => {
    setIsLoading(true);

    const resetFn = authResetPassword || apiResetPasswordForEmail;
    const { error } = await resetFn(values.email.trim());
    setIsLoading(false);

    if (error) {
      setErrorMsg(error.message || t("auth.resetRequestFailed"));
    } else {
      setSuccessMsg(t("auth.resetLinkSent"));
    }
  };

  const onUpdatePassword = async (values: ResetValues) => {
    setIsLoading(true);

    const updateFn = authUpdatePassword || apiUpdatePassword;
    const targetEmail = user?.email?.trim() || searchParams.get("email")?.trim() || undefined;
    const { error } = await updateFn(values.newPassword, { email: targetEmail });
    setIsLoading(false);

    if (error) {
      setErrorMsg(error.message || t("auth.updateFailed"));
    } else {
      setSuccessMsg(t("auth.passwordUpdated"));
      resetForm.reset({ newPassword: "", confirmPassword: "" });
    }
  };

  // Validation messages appear in the same alert box as API errors (first failing rule only).
  const submitForgot = (e: FormEvent) => {
    clearMessages();
    return forgotForm.handleSubmit((values) => run(() => onResetRequest(values)), (errors: FieldErrors<ForgotValues>) =>
      setErrorMsg(errors.email?.message ?? null)
    )(e);
  };

  const submitReset = (e: FormEvent) => {
    clearMessages();
    return resetForm.handleSubmit((values) => run(() => onUpdatePassword(values)), (errors: FieldErrors<ResetValues>) =>
      setErrorMsg(errors.newPassword?.message ?? errors.confirmPassword?.message ?? null)
    )(e);
  };

  return {
    view,
    gate,
    isLoading,
    errorMsg,
    successMsg,
    loginForm,
    forgotForm,
    resetForm,
    submitLogin: loginForm.handleSubmit((values) => run(() => onLogin(values))),
    submitForgot,
    submitReset,
    goForgot,
    backToLoginFromForgot,
    backToLoginFromReset,
  };
}
