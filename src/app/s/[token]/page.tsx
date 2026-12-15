import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Brand } from "@/components/brand";
import { FilePreview } from "@/components/file-preview";
import { getFileByShareToken } from "@/lib/queries/file";
import { readResponse, SHARE_TOKEN_PATTERN } from "@/lib/files/record";
import { createReadUrl } from "@/lib/files/storage";

export const metadata: Metadata = {
  title: "Shared file · Terasandi",
  robots: { index: false, follow: false },
};

// The token is request data, so this page cannot be prerendered.
export const instant = false;

async function findSharedFile(token: string) {
  if (!SHARE_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const row = await getFileByShareToken(token);

  if (
    !row ||
    (row.shareExpiresAt !== null &&
      new Date(row.shareExpiresAt).getTime() <= Date.now())
  ) {
    return null;
  }

  return row;
}

async function SharedFile({ token }: { token: string }) {
  const row = await findSharedFile(token);

  if (!row) {
    notFound();
  }

  const [contentUrl, downloadUrl] = await Promise.all([
    createReadUrl(row.storageKey, readResponse(row.mimeType, row.name, true)),
    createReadUrl(row.storageKey, readResponse(row.mimeType, row.name, false)),
  ]);

  return (
    <main className="flex min-h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
        <Link href="/" aria-label="Terasandi home">
          <Brand />
        </Link>
        <p className="ml-auto text-xs text-muted-foreground">Shared by link</p>
      </header>
      <FilePreview
        file={row}
        contentUrl={contentUrl}
        downloadUrl={downloadUrl}
      />
    </main>
  );
}

export default async function SharedFilePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return <SharedFile token={token} />;
}
