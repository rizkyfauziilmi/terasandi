import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listStarredFiles } from "@/lib/queries/file";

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

  const files = await listStarredFiles(user.id);

  return <StarredFiles files={files} />;
}

export default function StarredPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <StarredFileList />
    </Suspense>
  );
}
