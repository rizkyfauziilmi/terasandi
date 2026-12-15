"use client";

import { CheckIcon, CopyIcon, LinkIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ShareDialog } from "@/app/(app)/_components/share-dialog";
import { FileTypeIcon } from "@/components/file-icon";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { copyText } from "@/lib/ui/clipboard";
import {
  FILE_TOAST_ID,
  shareExpiryLabel,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

function SharedLinkRow({
  file,
  onManage,
}: {
  file: FileRecord;
  onManage: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const expiry = shareExpiryLabel(file.shareExpiresAt);
  const expired = expiry.startsWith("Expired");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!file.shareToken) return;

    const expiredNow =
      file.shareExpiresAt !== null &&
      new Date(file.shareExpiresAt).getTime() <= Date.now();

    if (expiredNow) {
      notifyError(
        "Link expired. Pick a new expiry before copying it.",
        FILE_TOAST_ID,
      );
      return;
    }

    try {
      await copyText(`${window.location.origin}/s/${file.shareToken}`);
      setCopied(true);
      notifySuccess("Link copied.", FILE_TOAST_ID);
    } catch {
      notifyError("Could not copy link.", FILE_TOAST_ID);
    }
  }

  return (
    <TableRow className="h-9">
      <TableCell className="max-w-0 py-2 pl-4">
        <div className="flex items-center gap-2">
          <FileTypeIcon
            mimeType={file.mimeType}
            className="size-4 shrink-0 text-muted-foreground"
          />
          <Link
            href={`/files/${file.id}/preview`}
            className="truncate hover:underline"
            title={file.name}
          >
            {file.name}
          </Link>
          {file.sharePassword ? (
            <LockIcon
              className="size-3 shrink-0 text-muted-foreground"
              aria-label="Password protected"
            />
          ) : null}
        </div>
      </TableCell>
      <TableCell>
        <span
          className={expired ? "text-destructive" : "text-muted-foreground"}
        >
          {expiry}
        </span>
      </TableCell>
      <TableCell className="w-10 pr-4">
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={copied ? "Copied" : `Copy link to ${file.name}`}
            disabled={expired}
            onClick={handleCopy}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </Button>
          <Button variant="outline" size="xs" onClick={onManage}>
            <LinkIcon />
            Manage
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function SharedLinks({ files }: { files: FileRecord[] }) {
  const [shareTarget, setShareTarget] = useState<FileRecord | null>(null);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Shared
        </h1>
        <p className="text-sm text-muted-foreground">
          Files with a public link. Manage expiry or revoke links here.
        </p>
      </header>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Shared files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "file" : "files"} with a public
            link
          </CardDescription>
        </CardHeader>

        <CardContent className="px-2">
          {files.length === 0 ? (
            <Empty className="border px-4 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LinkIcon />
                </EmptyMedia>
                <EmptyTitle>No shared links yet</EmptyTitle>
                <EmptyDescription>
                  Open a file&apos;s Share dialog from My drive to create a
                  public link.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Expired at</TableHead>
                  <TableHead className="w-10 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => (
                  <SharedLinkRow
                    key={file.id}
                    file={file}
                    onManage={() => setShareTarget(file)}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {shareTarget ? (
        <ShareDialog
          key={shareTarget.id}
          file={shareTarget}
          open
          onOpenChange={(open) => {
            if (!open) setShareTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
