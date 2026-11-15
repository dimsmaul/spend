import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Login: empty fields are silently ignored (the submit simply does nothing). */
export const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
});

export const makeForgotSchema = (t: T) =>
  z.object({
    email: z.string().refine((v) => v.trim() !== "", t("auth.emailRequired")),
  });

/** Reports only the first failing rule, in the same order the page always checked them. */
export const makeResetSchema = (t: T) =>
  z
    .object({
      newPassword: z.string(),
      confirmPassword: z.string(),
    })
    .superRefine((v, ctx) => {
      const issue = (message: string, path: "newPassword" | "confirmPassword") =>
        ctx.addIssue({ code: "custom", path: [path], message });
      if (!v.newPassword || !v.newPassword.trim()) return issue(t("auth.newPasswordRequired"), "newPassword");
      if (v.newPassword.length < 6) return issue(t("auth.passwordMin6"), "newPassword");
      if (v.newPassword.length > 256) return issue(t("auth.passwordMax256"), "newPassword");
      if (v.newPassword !== v.confirmPassword) return issue(t("auth.passwordMismatch"), "confirmPassword");
    });

/** Reports only the first failing rule (email, then password length, then confirmation). */
export const makeSetupSchema = (t: T) =>
  z
    .object({
      name: z.string(),
      email: z.string(),
      password: z.string(),
      confirmPassword: z.string(),
    })
    .superRefine((v, ctx) => {
      const issue = (message: string, path: "email" | "password" | "confirmPassword") =>
        ctx.addIssue({ code: "custom", path: [path], message });
      const trimmedEmail = v.email.trim();
      if (!trimmedEmail || !trimmedEmail.includes("@")) return issue(t("setup.emailInvalid"), "email");
      if (v.password.length < 6) return issue(t("setup.passwordMin6"), "password");
      if (v.password !== v.confirmPassword) return issue(t("setup.passwordMismatch"), "confirmPassword");
    });

export type SetupValues = z.infer<ReturnType<typeof makeSetupSchema>>;

export type LoginValues = z.infer<typeof loginSchema>;
export type ForgotValues = z.infer<ReturnType<typeof makeForgotSchema>>;
export type ResetValues = z.infer<ReturnType<typeof makeResetSchema>>;
