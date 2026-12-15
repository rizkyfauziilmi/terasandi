"use client";

import { StarIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { setStarred } from "@/app/(app)/actions";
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
import {
  FILE_DATE_FORMAT,
  FILE_TOAST_ID,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

function StarredFileRow({ file }: { file: FileRecord }) {
  const [isUpdating, setIsUpdating] = useState(false);

  async function handleUnstar() {
    if (isUpdating) return;

    setIsUpdating(true);

    try {
      const result = await setStarred(file.id, false);

      if (result.error) {
        throw new Error(result.error);
      }

      notifySuccess("Removed from starred.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error
          ? error.message
          : "Could not remove from starred.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsUpdating(false);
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
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {FILE_DATE_FORMAT.format(new Date(file.updatedAt))}
      </TableCell>
      <TableCell className="w-10 pr-4">
        <div className="flex items-center justify-end">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove ${file.name} from starred`}
            disabled={isUpdating}
            onClick={handleUnstar}
          >
            <StarIcon className="fill-current" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function StarredFiles({ files }: { files: FileRecord[] }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Starred
        </h1>
        <p className="text-sm text-muted-foreground">
          Files you starred from My drive. Unstar one to remove it here.
        </p>
      </header>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Starred files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "file" : "files"} starred
          </CardDescription>
        </CardHeader>

        <CardContent className="px-2">
          {files.length === 0 ? (
            <Empty className="border px-4 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <StarIcon />
                </EmptyMedia>
                <EmptyTitle>No starred files yet</EmptyTitle>
                <EmptyDescription>
                  Open a file&apos;s menu in My drive and choose Add to starred.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Modified</TableHead>
                  <TableHead className="w-10 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => (
                  <StarredFileRow key={file.id} file={file} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
