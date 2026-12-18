import { eq } from "drizzle-orm";

import { db } from "@/db";
import { user } from "@/db/schema";
import {
  clampUploadConcurrency,
  DEFAULT_UPLOAD_CONCURRENCY,
} from "./upload-concurrency";

export async function getUserUploadConcurrency(userId: string) {
  const [row] = await db
    .select({ uploadConcurrency: user.uploadConcurrency })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  return clampUploadConcurrency(
    row?.uploadConcurrency ?? DEFAULT_UPLOAD_CONCURRENCY,
  );
}

export async function setUserUploadConcurrency(
  userId: string,
  concurrency: number,
) {
  await db
    .update(user)
    .set({ uploadConcurrency: clampUploadConcurrency(concurrency) })
    .where(eq(user.id, userId));
}
