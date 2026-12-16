import { z } from "zod";

import { MAX_STORAGE_QUOTA_GB } from "@/lib/files/record";

export const quotaSchema = z.object({
  quotaGb: z
    .string()
    .trim()
    .min(1, "Quota is required")
    .regex(/^\d+$/, "Use a whole number of GB")
    .refine(
      (value) => Number(value) <= MAX_STORAGE_QUOTA_GB,
      `Quota must be at most ${MAX_STORAGE_QUOTA_GB} GB`,
    ),
});

export const updateQuotaSchema = z.object({
  userId: z.string().min(1),
  quotaGb: z.number().int().min(0).max(MAX_STORAGE_QUOTA_GB),
});

export type QuotaValues = z.infer<typeof quotaSchema>;
