import { headers } from "next/headers";

import { auth } from "@/lib/auth/server";
import { getStorageOverview } from "@/lib/queries/storage";
import { StorageUsage } from "./storage-usage";

export async function StorageUsageSection() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return null;
  }

  const overview = await getStorageOverview(session.user.id);

  if (!overview) {
    return null;
  }

  return (
    <StorageUsage
      usedBytes={overview.usedBytes}
      quotaBytes={overview.quotaBytes}
      serverFull={overview.serverFull}
    />
  );
}
