"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { isAdmin } from "@/lib/auth/is-admin";
import { auth } from "@/lib/auth/server";
import { BYTES_PER_GB } from "@/lib/files/record";
import {
  getStoredAppSettings,
  setStoredAppSettings,
} from "@/lib/settings/app-settings";
import { updateAppSettingsSchema } from "./_components/app-settings-schema";

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || !isAdmin(session.user.role)) {
    return null;
  }

  return session.user;
}

export async function getAppSettings(): Promise<{
  error?: string;
  settings?: Awaited<ReturnType<typeof getStoredAppSettings>>;
}> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  return { settings: await getStoredAppSettings() };
}

export async function updateAppSettings(input: {
  maxUploadSizeGb: number;
  storageCapacityGb: number;
  defaultUserQuotaGb: number;
}): Promise<{ error?: string }> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  const parsed = updateAppSettingsSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Enter valid app settings." };
  }

  await setStoredAppSettings({
    maxUploadSizeBytes: Math.max(
      1,
      Math.floor(parsed.data.maxUploadSizeGb * BYTES_PER_GB),
    ),
    storageCapacityBytes: Math.floor(
      parsed.data.storageCapacityGb * BYTES_PER_GB,
    ),
    defaultUserQuotaBytes: Math.floor(
      parsed.data.defaultUserQuotaGb * BYTES_PER_GB,
    ),
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/dashboard");

  return {};
}
