import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listRecentFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { RecentFiles } from "./_components/recent-files";

export const metadata: Metadata = {
  title: "Recent · Terasandi",
};

async function RecentFileList() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const files = await listRecentFiles(user.id);

  return <RecentFiles files={files} />;
}

export default function RecentPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <RecentFileList />
    </Suspense>
  );
}
