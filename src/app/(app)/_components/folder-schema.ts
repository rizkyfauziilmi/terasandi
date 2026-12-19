import { z } from "zod";

export const folderNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(255, "Name must be at most 255 characters.")
    .refine(
      (name) =>
        name !== "." &&
        name !== ".." &&
        !/[\\/]/.test(name) &&
        !/[\u0000-\u001f\u007f]/.test(name),
      "Name cannot contain slashes or control characters.",
    ),
});

export type FolderNameValues = z.infer<typeof folderNameSchema>;
