import { Suspense } from "react";

import { AppShell } from "./_components/app-shell";
import { StorageUsageSkeleton } from "./_components/storage-usage";
import { StorageUsageSection } from "./_components/storage-usage-section";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      storageUsage={
        <Suspense fallback={<StorageUsageSkeleton />}>
          <StorageUsageSection />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
