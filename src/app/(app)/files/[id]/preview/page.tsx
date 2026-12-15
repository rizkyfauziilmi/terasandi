import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ShareButton } from "@/app/(app)/_components/share-dialog";
import { FilePreview, FilePreviewSkeleton } from "@/components/file-preview";
import { auth } from "@/lib/auth/server";
import { getFileById } from "@/lib/queries/file";
import { readResponse } from "@/lib/files/record";
import { createReadUrl } from "@/lib/files/storage";

export const metadata: Metadata = {
  title: "File preview · Terasandi",
};

// The app shell reads usePathname(), so a dynamic id cannot pre-render instantly.
export const instant = false;

async function FilePreviewContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const { id } = await params;

  const row = await getFileById(id, session.user.id);

  if (!row) {
    notFound();
  }

  const { storageKey, ...record } = row;
  const contentUrl = await createReadUrl(
    storageKey,
    readResponse(record.mimeType, record.name, true),
  );

  return (
    <FilePreview
      key={record.id}
      file={record}
      contentUrl={contentUrl}
      shareAction={<ShareButton file={record} />}
    />
  );
}

export default function FilePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<FilePreviewSkeleton />}>
      <FilePreviewContent params={params} />
    </Suspense>
  );
}
