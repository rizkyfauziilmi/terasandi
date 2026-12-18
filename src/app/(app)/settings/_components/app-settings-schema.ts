import { z } from "zod";

import {
  MAX_STORAGE_CAPACITY_GB,
  MAX_STORAGE_QUOTA_GB,
  MAX_UPLOAD_SIZE_GB,
} from "@/lib/files/record";
import { GB_INPUT_PATTERN, parseGbInput } from "@/lib/files/gb-input";

export const appSettingsSchema = z.object({
  maxUploadSizeGb: z
    .string()
    .trim()
    .min(1, "Max upload size is required")
    .regex(GB_INPUT_PATTERN, "Use a number in GB")
    .refine(
      (value) =>
        parseGbInput(value) >= 0.001 &&
        parseGbInput(value) <= MAX_UPLOAD_SIZE_GB,
      `Max upload size must be between 0.001 and ${MAX_UPLOAD_SIZE_GB} GB`,
    ),
  storageCapacityGb: z
    .string()
    .trim()
    .min(1, "Server storage capacity is required")
    .regex(GB_INPUT_PATTERN, "Use a number in GB")
    .refine(
      (value) => parseGbInput(value) <= MAX_STORAGE_CAPACITY_GB,
      `Server storage capacity must be at most ${MAX_STORAGE_CAPACITY_GB} GB`,
    ),
  defaultUserQuotaGb: z
    .string()
    .trim()
    .min(1, "Default user storage is required")
    .regex(GB_INPUT_PATTERN, "Use a number in GB")
    .refine(
      (value) => parseGbInput(value) <= MAX_STORAGE_QUOTA_GB,
      `Default user storage must be at most ${MAX_STORAGE_QUOTA_GB} GB`,
    ),
});

export const updateAppSettingsSchema = z.object({
  maxUploadSizeGb: z.number().finite().min(0.001).max(MAX_UPLOAD_SIZE_GB),
  storageCapacityGb: z.number().finite().min(0).max(MAX_STORAGE_CAPACITY_GB),
  defaultUserQuotaGb: z.number().finite().min(0).max(MAX_STORAGE_QUOTA_GB),
});

export type AppSettingsValues = z.infer<typeof appSettingsSchema>;
