import { eq } from "drizzle-orm";

import { db } from "@/db";
import { appSetting } from "@/db/schema";

const SETTINGS_ID = 1;
const DEFAULT_MAX_UPLOAD_SIZE_BYTES = 1024 ** 3;
const DEFAULT_USER_QUOTA_BYTES = 10 * 1024 ** 3;

export type AppSettings = {
  maxUploadSizeBytes: number;
  storageCapacityBytes: number;
  defaultUserQuotaBytes: number;
};

export async function getStoredAppSettings(): Promise<AppSettings> {
  const [row] = await db
    .select({
      maxUploadSizeBytes: appSetting.maxUploadSizeBytes,
      storageCapacityBytes: appSetting.storageCapacityBytes,
      defaultUserQuotaBytes: appSetting.defaultUserQuotaBytes,
    })
    .from(appSetting)
    .where(eq(appSetting.id, SETTINGS_ID))
    .limit(1);

  return {
    maxUploadSizeBytes:
      row?.maxUploadSizeBytes ?? DEFAULT_MAX_UPLOAD_SIZE_BYTES,
    storageCapacityBytes: row?.storageCapacityBytes ?? 0,
    defaultUserQuotaBytes:
      row?.defaultUserQuotaBytes ?? DEFAULT_USER_QUOTA_BYTES,
  };
}

export async function setStoredAppSettings(settings: AppSettings) {
  await db
    .insert(appSetting)
    .values({ id: SETTINGS_ID, ...settings })
    .onConflictDoUpdate({
      target: appSetting.id,
      set: {
        maxUploadSizeBytes: settings.maxUploadSizeBytes,
        storageCapacityBytes: settings.storageCapacityBytes,
        defaultUserQuotaBytes: settings.defaultUserQuotaBytes,
      },
    });
}
