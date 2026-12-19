import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listRecentFiles } from "@/lib/queries/file";
import { listFolderTree } from "@/lib/queries/folder";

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

  const [files, folders] = await Promise.all([
    listRecentFiles(user.id),
    listFolderTree(user.id),
  ]);

  return <RecentFiles files={files} folders={folders} />;
}

export default function RecentPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <RecentFileList />
    </Suspense>
  );
}
