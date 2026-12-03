import { z } from "zod";

/** Form fields are strings (what inputs hold). */
export const csvImportSchema = z.object({
  bank: z.string().min(1),
  /** The wallet the drafts go to; a PDF import needs one. */
  walletId: z.string(),
});

export type CsvImportValues = z.infer<typeof csvImportSchema>;
