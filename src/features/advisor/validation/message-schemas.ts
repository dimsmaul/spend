import { z } from "zod";

/** Blank messages are ignored by the hook, so no error text is needed here. */
export const messageSchema = z.object({
  message: z.string(),
});

export type MessageValues = z.infer<typeof messageSchema>;
