import { z } from "zod";

import { SHARE_PASSWORD_MAX, SHARE_PASSWORD_MIN } from "@/lib/files/record";

export const sharePasswordSchema = z.object({
  password: z
    .string()
    .min(SHARE_PASSWORD_MIN, `Use at least ${SHARE_PASSWORD_MIN} characters.`)
    .max(SHARE_PASSWORD_MAX, `Use at most ${SHARE_PASSWORD_MAX} characters.`),
});

export type SharePasswordValues = z.infer<typeof sharePasswordSchema>;
