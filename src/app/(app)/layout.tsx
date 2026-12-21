import { headers } from "next/headers";
import { Suspense, type ReactNode } from "react";

import { auth } from "@/lib/auth/server";
import { AppShell } from "./_components/app-shell";
import { StorageUsageSkeleton } from "./_components/storage-usage";
import { StorageUsageSection } from "./_components/storage-usage-section";

async function AppShellWithSession({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <AppShell
      initialSession={session}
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

function AppShellFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <div className="h-6 w-24 animate-pulse rounded-md bg-muted" />
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <AppShellWithSession>{children}</AppShellWithSession>
    </Suspense>
  );
}
