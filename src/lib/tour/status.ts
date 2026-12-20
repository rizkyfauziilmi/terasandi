import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { user } from "@/db/schema";

// Completion is one-way: replaying the tour must not move the timestamp.
export async function markTourCompleted(userId: string) {
  await db
    .update(user)
    .set({ tourCompletedAt: new Date() })
    .where(and(eq(user.id, userId), isNull(user.tourCompletedAt)));
}
