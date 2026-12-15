import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth/server";
import { listSharedFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { SharedLinks } from "./_components/shared-links";

export const metadata: Metadata = {
  title: "Shared · Terasandi",
};

async function SharedFiles() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const files = await listSharedFiles(session.user.id);

  return <SharedLinks files={files} />;
}

export default function SharedPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <SharedFiles />
    </Suspense>
  );
}
