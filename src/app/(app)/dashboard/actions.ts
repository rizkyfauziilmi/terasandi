"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { user } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/session";
import { BYTES_PER_GB } from "@/lib/files/record";
import { listUserStorage } from "@/lib/queries/storage";
import { updateQuotaSchema } from "./_components/quota-schema";

export async function getUserStorage(): Promise<{
  error?: string;
  storage?: Awaited<ReturnType<typeof listUserStorage>>;
}> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  return { storage: await listUserStorage() };
}

export async function updateUserQuota(input: {
  userId: string;
  quotaGb: number;
}): Promise<{ error?: string }> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  const parsed = updateQuotaSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Enter a valid storage quota." };
  }

  const quotaBytes = Math.floor(parsed.data.quotaGb * BYTES_PER_GB);
  const [updated] = await db
    .update(user)
    .set({ storageQuotaBytes: quotaBytes })
    .where(eq(user.id, parsed.data.userId))
    .returning({ id: user.id });

  if (!updated) {
    return { error: "User not found" };
  }

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/dashboard");

  return {};
}
