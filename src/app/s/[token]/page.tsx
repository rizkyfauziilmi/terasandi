import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Brand } from "@/components/brand";
import { FilePreview } from "@/components/file-preview";
import { getFileByShareToken } from "@/lib/queries/file";
import { readResponse, SHARE_TOKEN_PATTERN } from "@/lib/files/record";
import { hasShareAccess, isShareViewLimited } from "@/lib/files/share-access";
import { createReadUrl } from "@/lib/files/storage";

import { UnlockForm } from "./_components/unlock-form";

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

function SharedHeader({ note }: { note: string }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <Link href="/" aria-label="Terasandi home">
        <Brand />
      </Link>
      <p className="ml-auto text-xs text-muted-foreground">{note}</p>
    </header>
  );
}

function SharedFrame({
  note,
  children,
}: {
  note: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-svh flex-col">
      <SharedHeader note={note} />
      <div className="flex flex-1 flex-col p-4">{children}</div>
    </main>
  );
}

async function SharedFile({ token }: { token: string }) {
  const row = await findSharedFile(token);

  if (!row) {
    notFound();
  }

  if (
    row.sharePasswordHash &&
    !(await hasShareAccess(token, row.sharePasswordHash))
  ) {
    return (
      <SharedFrame note="Password protected">
        <div className="flex flex-1 items-center justify-center p-6">
          <UnlockForm token={token} />
        </div>
      </SharedFrame>
    );
  }

  const { storageKey, sharePasswordHash, ...record } = row;
  const [contentUrl, downloadUrl] = await Promise.all([
    createReadUrl(storageKey, readResponse(record.mimeType, record.name, true)),
    createReadUrl(
      storageKey,
      readResponse(record.mimeType, record.name, false),
    ),
  ]);

  return (
    <SharedFrame
      note={sharePasswordHash ? "Password protected" : "Shared by link"}
    >
      <FilePreview
        file={record}
        contentUrl={contentUrl}
        downloadUrl={downloadUrl}
      />
    </SharedFrame>
  );
}

export default async function SharedFilePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (await isShareViewLimited(await headers())) {
    return (
      <SharedFrame note="Too many requests">
        <p className="text-sm text-muted-foreground">
          Too many requests. Try again in a minute.
        </p>
      </SharedFrame>
    );
  }

  return <SharedFile token={token} />;
}
