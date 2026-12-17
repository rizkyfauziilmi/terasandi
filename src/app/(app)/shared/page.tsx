import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { listSharedFiles } from "@/lib/queries/file";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { SharedLinks } from "./_components/shared-links";

export const metadata: Metadata = {
  title: "Shared · Terasandi",
};

async function SharedFiles() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const files = await listSharedFiles(user.id);

  return <SharedLinks files={files} />;
}

export default function SharedPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <SharedFiles />
    </Suspense>
  );
}
