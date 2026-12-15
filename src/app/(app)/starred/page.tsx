import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth/server";
import { listStarredFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { StarredFiles } from "./_components/starred-files";

export const metadata: Metadata = {
  title: "Starred · Terasandi",
};

async function StarredFileList() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const files = await listStarredFiles(session.user.id);

  return <StarredFiles files={files} />;
}

export default function StarredPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <StarredFileList />
    </Suspense>
  );
}
