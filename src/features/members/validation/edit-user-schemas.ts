import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";
import { isValidEmail } from "../query/users";

type T = I18nContextType["t"];

export const makeEditUserSchema = (t: T) =>
  z.object({
    name: z.string().trim().min(1, t("members.errors.nameRequired")),
    email: z
      .string()
      .refine((v) => v.trim() !== "", t("members.emailRequired"))
      .refine((v) => v.trim() === "" || isValidEmail(v), t("members.emailInvalid")),
    role: z.enum(["member", "admin"]),
    status: z.enum(["active", "disabled", "invited"]),
  });

export type EditUserValues = z.infer<ReturnType<typeof makeEditUserSchema>>;
