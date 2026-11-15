import { z } from "zod";

/** Form fields are strings (what inputs hold). */
export const csvImportSchema = z.object({
  bank: z.string().min(1),
});

export type CsvImportValues = z.infer<typeof csvImportSchema>;
