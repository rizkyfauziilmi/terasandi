import { z } from "zod";

export const unlockSchema = z.object({
  password: z.string().min(1, "Enter the password."),
});

export type UnlockValues = z.infer<typeof unlockSchema>;
