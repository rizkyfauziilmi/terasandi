import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { isAdmin } from "@/lib/auth/is-admin";
import { requireUser } from "@/lib/auth/session";
import { getStoredAppSettings } from "@/lib/settings/app-settings";
import { getUserUploadConcurrency } from "@/lib/settings/user-settings";
import { SettingsView } from "./_components/settings-view";

export const metadata: Metadata = {
  title: "Settings · Terasandi",
};

async function SettingsContent() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const admin = isAdmin(user.role);
  const [concurrency, appSettings] = await Promise.all([
    getUserUploadConcurrency(user.id),
    admin ? getStoredAppSettings() : Promise.resolve(null),
  ]);

  return (
    <SettingsView
      isAdmin={admin}
      uploadSettings={{ concurrency }}
      appSettings={appSettings}
    />
  );
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-11 w-48 rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
