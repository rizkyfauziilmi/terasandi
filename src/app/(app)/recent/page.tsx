import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth/server";
import { listRecentFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { RecentFiles } from "./_components/recent-files";

export const metadata: Metadata = {
  title: "Recent · Terasandi",
};

async function RecentFileList() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const files = await listRecentFiles(session.user.id);

  return <RecentFiles files={files} />;
}

export default function RecentPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <RecentFileList />
    </Suspense>
  );
}
