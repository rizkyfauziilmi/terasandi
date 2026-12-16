"use client";

import { MoreHorizontalIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { mutate } from "swr";

import {
  deleteFileForever,
  emptyTrash,
  restoreFile,
} from "@/app/(app)/actions";
import { FileTypeIcon } from "@/components/file-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

function TrashFileRow({
  file,
  isBusy,
  onRestore,
  onDeleteForever,
}: {
  file: FileRecord;
  isBusy: boolean;
  onRestore: (file: FileRecord) => void;
  onDeleteForever: (file: FileRecord) => void;
}) {
  return (
    <TableRow className="h-9">
      <TableCell className="max-w-0 py-2 pl-4">
        <div className="flex items-center gap-2">
          <FileTypeIcon
            mimeType={file.mimeType}
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="truncate" title={file.name}>
            {file.name}
          </span>
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {file.deletedAt
          ? FILE_DATE_FORMAT.format(new Date(file.deletedAt))
          : "—"}
      </TableCell>
      <TableCell className="w-10 pr-4">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Actions for ${file.name}`}
                disabled={isBusy}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem disabled={isBusy} onClick={() => onRestore(file)}>
              <RotateCcwIcon />
              Restore
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              disabled={isBusy}
              onClick={() => onDeleteForever(file)}
            >
              <Trash2Icon />
              Delete forever
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

export function TrashFiles({ files }: { files: FileRecord[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRecord | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [isWorking, setIsWorking] = useState(false);

  async function handleRestore(file: FileRecord) {
    if (busyId) return;

    setBusyId(file.id);

    try {
      const result = await restoreFile(file.id);

      if (result.error) {
        throw new Error(result.error);
      }

      notifySuccess("File restored.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not restore file.",
        FILE_TOAST_ID,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDeleteForever() {
    if (!deleteTarget || isWorking) return;

    setIsWorking(true);

    try {
      const result = await deleteFileForever(deleteTarget.id);

      if (result.error) {
        throw new Error(result.error);
      }

      void mutate("admin/storage", undefined, { revalidate: true });
      setDeleteTarget(null);
      notifySuccess("File deleted forever.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error
          ? error.message
          : "Could not delete file forever.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsWorking(false);
    }
  }

  async function confirmEmpty() {
    if (isWorking) return;

    setIsWorking(true);

    try {
      const result = await emptyTrash();

      if (result.error) {
        throw new Error(result.error);
      }

      void mutate("admin/storage", undefined, { revalidate: true });
      setEmptyOpen(false);
      notifySuccess("Trash emptied.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not empty the trash.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Trash
        </h1>
        <p className="text-sm text-muted-foreground">
          Files you removed from My drive. Restore one to put it back, or delete
          it forever.
        </p>
      </header>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Trashed files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "item" : "items"} in the trash
          </CardDescription>
          <CardAction>
            <Button
              variant="destructive"
              size="sm"
              disabled={files.length === 0}
              onClick={() => setEmptyOpen(true)}
            >
              <Trash2Icon />
              Empty trash
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="px-2">
          {files.length === 0 ? (
            <Empty className="border px-4 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Trash2Icon />
                </EmptyMedia>
                <EmptyTitle>Trash is empty</EmptyTitle>
                <EmptyDescription>
                  Files you remove from My drive show up here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Deleted</TableHead>
                  <TableHead className="w-10 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => (
                  <TrashFileRow
                    key={file.id}
                    file={file}
                    isBusy={busyId === file.id}
                    onRestore={handleRestore}
                    onDeleteForever={setDeleteTarget}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isWorking) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete forever?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteTarget?.name}” will be permanently deleted. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isWorking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isWorking}
              onClick={confirmDeleteForever}
            >
              {isWorking ? "Deleting…" : "Delete forever"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={emptyOpen} onOpenChange={setEmptyOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty the trash?</AlertDialogTitle>
            <AlertDialogDescription>
              All {files.length} {files.length === 1 ? "item" : "items"} in the
              trash will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isWorking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isWorking}
              onClick={confirmEmpty}
            >
              {isWorking ? "Emptying…" : "Empty trash"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
