import { z } from "zod";

export const moveItemSchema = z.object({
  targetFolderId: z.string().min(1, "Pick a destination."),
});

export type MoveItemValues = z.infer<typeof moveItemSchema>;
