"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  FolderOpenIcon,
  FolderPlusIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type {
  ColumnFiltersState,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";

import {
  DataTable,
  DataTableEmptyState,
  DataTableNoResults,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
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
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { renameFile, setStarred, trashFiles } from "@/app/(app)/actions";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifyInfo, notifySuccess } from "@/lib/ui/notify";

import { UploadDialog } from "./upload-dialog";
import { useFileDrop } from "./use-file-drop";
import { ShareDialog } from "./share-dialog";
import { MoveToTrashDialog } from "./move-to-trash-dialog";
import { createDriveFileColumns } from "./drive-columns";
import { renameFileSchema, type RenameFileValues } from "./rename-file-schema";

function notifyNotConnected(action: string) {
  notifyInfo(`${action} is not connected yet.`, FILE_TOAST_ID);
}

function DriveHeader({ onUpload }: { onUpload: () => void }) {
  return (
    <PageHeader
      icon={FolderOpenIcon}
      title="My drive"
      description="Drag files anywhere on this page to upload, or use Upload."
      actions={
        <Button onClick={onUpload} aria-label="Upload files">
          <UploadIcon data-icon="inline-start" />
          Upload
        </Button>
      }
    />
  );
}

export function DriveBrowserSkeleton() {
  return (
    <>
      <Skeleton className="h-9 w-48" />
      <Card>
        <CardContent className="flex flex-col gap-2 px-4 pt-1 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardContent>
      </Card>
    </>
  );
}

type RenameFileDialogProps = {
  file: FileRecord;
  isRenaming: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => void;
};

function RenameFileDialog({
  file,
  isRenaming,
  onOpenChange,
  onConfirm,
}: RenameFileDialogProps) {
  const form = useForm<RenameFileValues>({
    resolver: zodResolver(renameFileSchema),
    mode: "onChange",
    defaultValues: { name: file.name },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isRenaming) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => onConfirm(values.name))}
        >
          <DialogHeader>
            <DialogTitle>Rename file</DialogTitle>
            <DialogDescription>
              Enter a new name for “{file.name}”.
            </DialogDescription>
          </DialogHeader>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="rename-file" className="sr-only">
                  File name
                </FieldLabel>
                <Input
                  {...field}
                  id="rename-file"
                  autoFocus
                  disabled={isRenaming}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" type="button" disabled={isRenaming} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isRenaming}>
              {isRenaming ? "Renaming…" : "Rename"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DriveBrowser({
  files: allFiles,
  maxFileSizeBytes,
  uploadConcurrency,
}: {
  files: FileRecord[];
  maxFileSizeBytes: number;
  uploadConcurrency: number;
}) {
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [renameTarget, setRenameTarget] = useState<FileRecord | null>(null);
  const [shareTarget, setShareTarget] = useState<FileRecord | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<FileRecord[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Dialog is portaled, but React events still bubble to this container, so
  // the page drop target stays off while the dialog handles its own drops.
  const drop = useFileDrop(
    (files) => {
      setDroppedFiles(files);
      setUploadOpen(true);
    },
    { enabled: !uploadOpen },
  );

  function handleUploadOpenChange(next: boolean) {
    setUploadOpen(next);
    if (!next) setDroppedFiles([]);
  }

  const query = String(
    columnFilters.find((filter) => filter.id === "name")?.value ?? "",
  );

  function handleQueryChange(value: string) {
    setColumnFilters(value ? [{ id: "name", value }] : []);
  }

  const toggleStar = useCallback(async (file: FileRecord, starred: boolean) => {
    const result = await setStarred(file.id, starred).catch(() => ({
      error: "Could not update starred.",
    }));

    if (result.error) {
      notifyError(result.error, FILE_TOAST_ID);
      return;
    }

    notifySuccess(
      starred ? "Added to starred." : "Removed from starred.",
      FILE_TOAST_ID,
    );
  }, []);

  const handleDeleteFile = useCallback((file: FileRecord) => {
    setDeleteTargets([file]);
  }, []);

  const columns = useMemo(
    () =>
      createDriveFileColumns({
        onRename: setRenameTarget,
        onShare: setShareTarget,
        onStar: toggleStar,
        onDelete: handleDeleteFile,
      }),
    [toggleStar, handleDeleteFile],
  );

  const table = useDataTable({
    data: allFiles,
    columns,
    getRowId: (file) => file.id,
    state: { columnFilters, rowSelection, sorting },
    onColumnFiltersChange: setColumnFilters,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
  });

  const fileCount = table.getFilteredRowModel().rows.length;
  const selectedFiles = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);

  async function confirmRename(name: string) {
    if (!renameTarget || isRenaming) return;

    setIsRenaming(true);

    try {
      const result = await renameFile(renameTarget.id, name);

      if (result.error || !result.file) {
        throw new Error(result.error ?? "Could not rename file.");
      }

      setRenameTarget(null);
      notifySuccess("File renamed.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not rename file.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsRenaming(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTargets || isDeleting) return;

    const targets = deleteTargets;

    setIsDeleting(true);

    const result = await trashFiles(targets.map((target) => target.id)).catch(
      () => ({ error: "Could not move file to trash.", ids: [] }),
    );
    const trashedIds = new Set(result.ids ?? []);
    const trashed = targets.filter((target) => trashedIds.has(target.id));
    const failed = targets.length - trashed.length;

    setIsDeleting(false);
    setDeleteTargets(null);
    setRowSelection((current) => {
      const next = { ...current };

      for (const entry of trashed) {
        delete next[entry.id];
      }

      return next;
    });

    if (failed > 0) {
      notifyError(
        trashed.length === 0
          ? "No files were moved to trash."
          : `${trashed.length} of ${targets.length} files moved to trash.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      trashed.length === 1
        ? "1 file moved to trash."
        : `${trashed.length} files moved to trash.`,
      FILE_TOAST_ID,
    );
  }

  return (
    <div className="relative flex flex-1 flex-col gap-6" {...drop.handlers}>
      <DriveHeader onUpload={() => setUploadOpen(true)} />

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Files</CardTitle>
          <CardDescription>
            {allFiles.length} {allFiles.length === 1 ? "item" : "items"} in My
            drive
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => notifyNotConnected("New folder")}
            >
              <FolderPlusIcon />
              New folder
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-2">
          {allFiles.length > 0 ? (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search files"
                toolbarEnd={
                  selectedFiles.length > 0 ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTargets(selectedFiles)}
                    >
                      <Trash2Icon />
                      Move to trash
                    </Button>
                  ) : null
                }
              />

              {fileCount > 0 ? (
                <>
                  <DataTable table={table} rowClassName="h-9" />
                  <DataTablePagination table={table} itemLabel="item" />
                </>
              ) : (
                <DataTableNoResults
                  query={query}
                  onClear={() => handleQueryChange("")}
                  itemLabel="files"
                />
              )}
            </>
          ) : (
            <DataTableEmptyState
              icon={<UploadIcon />}
              title="No files yet"
              description="Drag files here or use Upload to store your first file in My drive."
            />
          )}
        </CardContent>
      </Card>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={handleUploadOpenChange}
        maxFileSizeBytes={maxFileSizeBytes}
        uploadConcurrency={uploadConcurrency}
        initialFiles={droppedFiles}
      />

      {drop.isDragging ? (
        <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/85 text-center">
          <UploadIcon className="size-6 text-muted-foreground" />
          <p className="font-medium">Drop files to upload</p>
          <p className="text-sm text-muted-foreground">
            Review them in the upload dialog before uploading.
          </p>
        </div>
      ) : null}

      {renameTarget ? (
        <RenameFileDialog
          key={renameTarget.id}
          file={renameTarget}
          isRenaming={isRenaming}
          onOpenChange={(open) => {
            if (!open && !isRenaming) setRenameTarget(null);
          }}
          onConfirm={confirmRename}
        />
      ) : null}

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

      <MoveToTrashDialog
        targets={deleteTargets}
        pending={isDeleting}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTargets(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
