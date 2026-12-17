import { requireUser } from "@/lib/auth/session";
import { getStorageOverview } from "@/lib/queries/storage";
import { StorageUsage } from "./storage-usage";

export async function StorageUsageSection() {
  const user = await requireUser();

  if (!user) {
    return null;
  }

  const overview = await getStorageOverview(user.id);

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
