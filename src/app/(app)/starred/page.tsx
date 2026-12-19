import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listStarredFiles } from "@/lib/queries/file";
import { listFolderTree } from "@/lib/queries/folder";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { StarredFiles } from "./_components/starred-files";

export const metadata: Metadata = {
  title: "Starred · Terasandi",
};

async function StarredFileList() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const [files, folders] = await Promise.all([
    listStarredFiles(user.id),
    listFolderTree(user.id),
  ]);

  return <StarredFiles files={files} folders={folders} />;
}

export default function StarredPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <StarredFileList />
    </Suspense>
  );
}
