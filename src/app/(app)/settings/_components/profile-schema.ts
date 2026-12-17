import { z } from "zod";

export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be 30 characters or fewer")
    .regex(
      /^[a-zA-Z0-9_.]+$/,
      "Use letters, numbers, underscores, or dots only",
    ),
});

export type ProfileValues = z.infer<typeof profileSchema>;
