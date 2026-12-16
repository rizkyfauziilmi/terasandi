import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth/server";
import { listFiles } from "@/lib/queries/file";
import { getStoredAppSettings } from "@/lib/settings/app-settings";

import {
  DriveBrowser,
  DriveBrowserSkeleton,
} from "./_components/drive-browser";

export const metadata: Metadata = {
  title: "My drive · Terasandi",
};

async function DriveFiles() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const [files, { maxUploadSizeBytes }] = await Promise.all([
    listFiles(session.user.id),
    getStoredAppSettings(),
  ]);

  return <DriveBrowser files={files} maxFileSizeBytes={maxUploadSizeBytes} />;
}

export default function Home() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <DriveFiles />
    </Suspense>
  );
}
