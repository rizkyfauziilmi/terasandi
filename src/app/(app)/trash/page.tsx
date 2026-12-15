import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth/server";
import { listTrashedFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { TrashFiles } from "./_components/trash-files";

export const metadata: Metadata = {
  title: "Trash · Terasandi",
};

async function TrashFileList() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const files = await listTrashedFiles(session.user.id);

  return <TrashFiles files={files} />;
}

export default function TrashPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <TrashFileList />
    </Suspense>
  );
}
