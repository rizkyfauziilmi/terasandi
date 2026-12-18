import { z } from "zod";

import {
  MAX_UPLOAD_CONCURRENCY,
  MIN_UPLOAD_CONCURRENCY,
} from "@/lib/settings/upload-concurrency";

export const uploadSettingsSchema = z.object({
  concurrency: z
    .string()
    .trim()
    .min(1, "Parallel uploads is required")
    .regex(/^\d+$/, "Use a whole number")
    .refine((value) => {
      const concurrency = Number(value);

      return (
        concurrency >= MIN_UPLOAD_CONCURRENCY &&
        concurrency <= MAX_UPLOAD_CONCURRENCY
      );
    }, `Use a number between ${MIN_UPLOAD_CONCURRENCY} and ${MAX_UPLOAD_CONCURRENCY}`),
});

export const updateUploadSettingsSchema = z.object({
  concurrency: z
    .number()
    .int()
    .min(MIN_UPLOAD_CONCURRENCY)
    .max(MAX_UPLOAD_CONCURRENCY),
});

export type UploadSettingsValues = z.infer<typeof uploadSettingsSchema>;
