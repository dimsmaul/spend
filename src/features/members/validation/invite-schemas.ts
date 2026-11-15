import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";
import { isValidEmail } from "../query/users";

type T = I18nContextType["t"];

export const makeInviteSchema = (t: T) =>
  z.object({
    email: z
      .string()
      .refine((v) => v.trim() !== "", t("members.emailRequired"))
      .refine((v) => v.trim() === "" || isValidEmail(v), t("members.emailInvalid")),
    role: z.enum(["member", "admin"]),
  });

export type InviteValues = z.infer<ReturnType<typeof makeInviteSchema>>;
