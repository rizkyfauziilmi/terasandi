import { z } from "zod";

export const BAN_DURATION_VALUES = [
  "permanent",
  "3600",
  "86400",
  "604800",
  "2592000",
] as const;

export const BAN_DURATION_OPTIONS: {
  value: (typeof BAN_DURATION_VALUES)[number];
  label: string;
}[] = [
  { value: "permanent", label: "Permanent" },
  { value: "3600", label: "1 hour" },
  { value: "86400", label: "1 day" },
  { value: "604800", label: "7 days" },
  { value: "2592000", label: "30 days" },
];

export const banSchema = z.object({
  reason: z.string().trim().max(200, "Reason must be at most 200 characters"),
  duration: z.enum(BAN_DURATION_VALUES),
});

export type BanValues = z.infer<typeof banSchema>;
