import { z } from "zod";

export const startSessionSchema = z.strictObject({
  consent: z.literal(true).optional(),
});

export type StartSessionInput = z.infer<typeof startSessionSchema>;