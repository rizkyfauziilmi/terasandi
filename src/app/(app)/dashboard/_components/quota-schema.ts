import { z } from "zod";

import { MAX_STORAGE_QUOTA_GB } from "@/lib/files/record";
import { GB_INPUT_PATTERN, parseGbInput } from "@/lib/files/gb-input";

export const quotaSchema = z.object({
  quotaGb: z
    .string()
    .trim()
    .min(1, "Quota is required")
    .regex(GB_INPUT_PATTERN, "Use a number in GB")
    .refine(
      (value) => parseGbInput(value) <= MAX_STORAGE_QUOTA_GB,
      `Quota must be at most ${MAX_STORAGE_QUOTA_GB} GB`,
    ),
});

export const updateQuotaSchema = z.object({
  userId: z.string().min(1),
  quotaGb: z.number().finite().min(0).max(MAX_STORAGE_QUOTA_GB),
});

export type QuotaValues = z.infer<typeof quotaSchema>;
