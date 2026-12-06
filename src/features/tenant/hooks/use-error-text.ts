import { useI18n } from "@/i18n/useI18n";

/** Turns a service error code (the message of the thrown Error) into text in the current language. */
export function useErrorText() {
  const { t } = useI18n();
  return (error: unknown) => {
    const code = error instanceof Error ? error.message : String(error ?? "");
    const key = `tenant.errors.${code}`;
    const text = t(key);
    return text === key ? t("tenant.errors.unknown", { code }) : text;
  };
}
