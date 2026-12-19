import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listTrashedFiles } from "@/lib/queries/file";
import { listTrashedFolders } from "@/lib/queries/folder";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { TrashFiles } from "./_components/trash-files";

export const metadata: Metadata = {
  title: "Trash · Terasandi",
};

async function TrashFileList() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const [folders, files] = await Promise.all([
    listTrashedFolders(user.id),
    listTrashedFiles(user.id),
  ]);

  return <TrashFiles folders={folders} files={files} />;
}

export default function TrashPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <TrashFileList />
    </Suspense>
  );
}
