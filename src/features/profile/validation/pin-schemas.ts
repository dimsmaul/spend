import { z } from "zod";

/** A PIN is exactly four digits (the input already strips non-digits). */
export const pinSchema = z.object({
  pin: z.string().length(4),
});

export type PinValues = z.infer<typeof pinSchema>;
