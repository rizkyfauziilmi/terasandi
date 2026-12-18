import { z } from "zod";

export const revokeSessionSchema = z.object({
  userId: z.string().min(1),
  sessionId: z.string().min(1),
});

export const revokeAllSessionsSchema = z.object({
  userId: z.string().min(1),
});
