import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listFiles } from "@/lib/queries/file";
import { getStoredAppSettings } from "@/lib/settings/app-settings";
import { getUserUploadConcurrency } from "@/lib/settings/user-settings";

import {
  DriveBrowser,
  DriveBrowserSkeleton,
} from "./_components/drive-browser";

export const metadata: Metadata = {
  title: "My drive · Terasandi",
};

async function DriveFiles() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const [files, { maxUploadSizeBytes }, uploadConcurrency] = await Promise.all([
    listFiles(user.id),
    getStoredAppSettings(),
    getUserUploadConcurrency(user.id),
  ]);

  return (
    <DriveBrowser
      files={files}
      maxFileSizeBytes={maxUploadSizeBytes}
      uploadConcurrency={uploadConcurrency}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <DriveFiles />
    </Suspense>
  );
}
