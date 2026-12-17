"use client";

import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { mutate } from "swr";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import {
  deleteFileForever,
  emptyTrash,
  restoreFile,
} from "@/app/(app)/actions";
import {
  DataTable,
  DataTableEmptyState,
  DataTableNoResults,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table";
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
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { createTrashFileColumns } from "./trash-columns";

export function TrashFiles({ files }: { files: FileRecord[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isBulkRestoring, setIsBulkRestoring] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<FileRecord[] | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);

  const removeFromSelection = useCallback((ids: string[]) => {
    setRowSelection((current) => {
      const next = { ...current };

      for (const id of ids) {
        delete next[id];
      }

      return next;
    });
  }, []);

  const handleRestore = useCallback(
    async (file: FileRecord) => {
      if (busyId) return;

      setBusyId(file.id);

      try {
        const result = await restoreFile(file.id);

        if (result.error) {
          throw new Error(result.error);
        }

        removeFromSelection([file.id]);
        notifySuccess("File restored.", FILE_TOAST_ID);
      } catch (error) {
        notifyError(
          error instanceof Error ? error.message : "Could not restore file.",
          FILE_TOAST_ID,
        );
      } finally {
        setBusyId(null);
      }
    },
    [busyId, removeFromSelection],
  );

  const handleDeleteForever = useCallback((file: FileRecord) => {
    setDeleteTargets([file]);
  }, []);

  const columns = useMemo(
    () =>
      createTrashFileColumns({
        busyId,
        onRestore: handleRestore,
        onDeleteForever: handleDeleteForever,
      }),
    [busyId, handleRestore, handleDeleteForever],
  );

  const table = useDataTable({
    data: files,
    columns,
    getRowId: (file) => file.id,
    state: { rowSelection, sorting },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
  });

  const selectedFiles = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);
  const searchQuery =
    (table.getColumn("name")?.getFilterValue() as string | undefined) ?? "";
  const filteredCount = table.getFilteredRowModel().rows.length;
  const isBusy = isWorking || isBulkRestoring || busyId !== null;

  async function handleRestoreSelected() {
    const targets = selectedFiles;

    if (!targets.length || isBusy) return;

    setIsBulkRestoring(true);

    const results = await Promise.all(
      targets.map((target) =>
        restoreFile(target.id).catch(() => ({
          error: "Could not restore file.",
        })),
      ),
    );
    const restored = targets.filter((_, index) => !results[index].error);
    const failed = targets.length - restored.length;

    setIsBulkRestoring(false);
    removeFromSelection(restored.map((file) => file.id));

    if (failed > 0) {
      notifyError(
        restored.length === 0
          ? "No files were restored."
          : `${restored.length} of ${targets.length} files restored.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      restored.length === 1
        ? "File restored."
        : `${restored.length} files restored.`,
      FILE_TOAST_ID,
    );
  }

  async function confirmDeleteForever() {
    if (!deleteTargets || isWorking) return;

    const targets = deleteTargets;

    setIsWorking(true);

    const results = await Promise.all(
      targets.map((target) =>
        deleteFileForever(target.id).catch(() => ({
          error: "Could not delete file forever.",
        })),
      ),
    );
    const deleted = targets.filter((_, index) => !results[index].error);
    const failed = targets.length - deleted.length;

    setIsWorking(false);

    if (deleted.length > 0) {
      void mutate("admin/storage", undefined, { revalidate: true });
      removeFromSelection(deleted.map((file) => file.id));
    }

    setDeleteTargets(null);

    if (failed > 0) {
      notifyError(
        deleted.length === 0
          ? "No files were deleted."
          : `${deleted.length} of ${targets.length} files deleted forever.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      deleted.length === 1
        ? "File deleted forever."
        : `${deleted.length} files deleted forever.`,
      FILE_TOAST_ID,
    );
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
      setRowSelection({});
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

  const deleteCount = deleteTargets?.length ?? 0;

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

        <CardContent className="flex flex-col gap-3 px-2">
          {files.length === 0 ? (
            <DataTableEmptyState
              icon={<Trash2Icon />}
              title="Trash is empty"
              description="Files you remove from My drive show up here."
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search trash"
                toolbarEnd={
                  selectedFiles.length > 0 ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleRestoreSelected()}
                      >
                        <RotateCcwIcon />
                        Restore
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => setDeleteTargets(selectedFiles)}
                      >
                        <Trash2Icon />
                        Delete forever
                      </Button>
                    </>
                  ) : null
                }
              />
              {filteredCount > 0 ? (
                <>
                  <DataTable table={table} rowClassName="h-9" />
                  <DataTablePagination table={table} itemLabel="file" />
                </>
              ) : (
                <DataTableNoResults
                  query={searchQuery}
                  onClear={() => table.getColumn("name")?.setFilterValue("")}
                  itemLabel="files"
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={deleteTargets !== null}
        onOpenChange={(open) => {
          if (!open && !isWorking) setDeleteTargets(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteCount === 1
                ? "Delete forever?"
                : `Delete ${deleteCount} files forever?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteCount === 1
                ? `“${deleteTargets?.[0].name}” will be permanently deleted. This cannot be undone.`
                : `The ${deleteCount} selected files will be permanently deleted. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isWorking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isWorking}
              onClick={confirmDeleteForever}
            >
              {isWorking
                ? "Deleting…"
                : deleteCount === 1
                  ? "Delete forever"
                  : `Delete ${deleteCount} files forever`}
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
