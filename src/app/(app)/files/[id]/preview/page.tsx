import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ShareButton } from "@/app/(app)/_components/share-dialog";
import { FilePreview, FilePreviewSkeleton } from "@/components/file-preview";
import { db } from "@/db";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { readResponse, serializeFile } from "@/lib/files";
import { createReadUrl } from "@/lib/storage";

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

  const [row] = await db
    .select({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      shareToken: file.shareToken,
      shareExpiresAt: file.shareExpiresAt,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
      storageKey: file.storageKey,
    })
    .from(file)
    .where(and(eq(file.id, id), eq(file.userId, session.user.id)))
    .limit(1);

  if (!row) {
    notFound();
  }

  const contentUrl = await createReadUrl(
    row.storageKey,
    readResponse(row.mimeType, row.name, true),
  );
  const record = serializeFile(row);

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
