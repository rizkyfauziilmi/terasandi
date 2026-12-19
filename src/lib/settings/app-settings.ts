import { eq } from "drizzle-orm";

import { db } from "@/db";
import { appSetting } from "@/db/schema";
import { getRedis } from "@/lib/redis";

const SETTINGS_ID = 1;
const DEFAULT_MAX_UPLOAD_SIZE_BYTES = 1024 ** 3;
const DEFAULT_USER_QUOTA_BYTES = 10 * 1024 ** 3;
const CACHE_KEY = "settings:app";
const CACHE_TTL_SECONDS = 60 * 60;

export type AppSettings = {
  maxUploadSizeBytes: number;
  storageCapacityBytes: number;
  defaultUserQuotaBytes: number;
};

export async function clearAppSettingsCache() {
  try {
    await (await getRedis()).del(CACHE_KEY);
  } catch (error) {
    console.error("Could not clear cached app settings", error);
  }
}

export async function getStoredAppSettings(): Promise<AppSettings> {
  let client: Awaited<ReturnType<typeof getRedis>> | null = null;

  try {
    client = await getRedis();
    const cached = await client.get(CACHE_KEY);

    if (cached) {
      return JSON.parse(cached) as AppSettings;
    }
  } catch (error) {
    console.error("Could not read cached app settings", error);
  }

  const [row] = await db
    .select({
      maxUploadSizeBytes: appSetting.maxUploadSizeBytes,
      storageCapacityBytes: appSetting.storageCapacityBytes,
      defaultUserQuotaBytes: appSetting.defaultUserQuotaBytes,
    })
    .from(appSetting)
    .where(eq(appSetting.id, SETTINGS_ID))
    .limit(1);

  const settings = {
    maxUploadSizeBytes:
      row?.maxUploadSizeBytes ?? DEFAULT_MAX_UPLOAD_SIZE_BYTES,
    storageCapacityBytes: row?.storageCapacityBytes ?? 0,
    defaultUserQuotaBytes:
      row?.defaultUserQuotaBytes ?? DEFAULT_USER_QUOTA_BYTES,
  };

  if (client) {
    try {
      await client.set(CACHE_KEY, JSON.stringify(settings), {
        EX: CACHE_TTL_SECONDS,
      });
    } catch (error) {
      console.error("Could not cache app settings", error);
    }
  }

  return settings;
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
  await clearAppSettingsCache();
}
