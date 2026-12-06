// The permission catalogue and the input checks. Pure, no I/O.

export const PERMISSIONS = [
  "tenant.settings.manage",
  "tenant.members.read",
  "tenant.members.manage",
  "tenant.roles.manage",
  "finance.accounts.read",
  "finance.accounts.manage",
  "finance.periods.manage",
  "finance.journals.read",
  "finance.journals.manage",
  "finance.contacts.read",
  "finance.contacts.manage",
  "finance.invoices.read",
  "finance.invoices.manage",
  "finance.bills.read",
  "finance.bills.manage",
  "finance.payments.manage",
  "finance.tax.read",
  "finance.reports.read",
] as const;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

/** A trimmed string of 1..max characters, or null. */
export const text = (value: unknown, max: number) => {
  const s = typeof value === "string" ? value.trim() : "";
  return s.length >= 1 && s.length <= max ? s : null;
};

/** Known, de-duplicated permission keys, or null when the input is not a list of them. */
export const permissionList = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((p) => (PERMISSIONS as readonly string[]).includes(p))
    ? [...new Set<string>(value)]
    : null;

/**
 * The company profile fields of a create or patch body. Returns the cleaned fields, or null when
 * one is invalid. With `partial`, only the fields that were sent are returned.
 */
export function tenantFields(body: any, partial: boolean): Record<string, unknown> | null {
  if (!body || typeof body !== "object") return null;
  const out: Record<string, unknown> = {};
  if (!partial || "name" in body) {
    const name = text(body.name, 200);
    if (!name) return null;
    out.name = name;
  }
  for (const [key, max] of [["legal_name", 200], ["address", 500]] as const) {
    if (!(key in body)) continue;
    if (body[key] === null || body[key] === "") out[key] = null;
    else if ((out[key] = text(body[key], max)) === null) return null;
  }
  if ("npwp" in body) {
    if (body.npwp === null || body.npwp === "") out.npwp = null;
    else {
      // 15 digits (old format) or 16 (NIK-style); dots, dashes and spaces are allowed as typed.
      const digits = String(body.npwp).replace(/[.\-\s]/g, "");
      if (!/^\d{15}(\d)?$/.test(digits)) return null;
      out.npwp = digits;
    }
  }
  if ("is_pkp" in body) {
    if (typeof body.is_pkp !== "boolean") return null;
    out.is_pkp = body.is_pkp;
  }
  return out;
}
