"use client";

import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { mutate } from "swr";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import {
  deleteFilesForever,
  deleteFoldersForever,
  emptyTrash,
  restoreFiles,
  restoreFolders,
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
import type { FolderRecord } from "@/lib/files/folder";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { createTrashFileColumns } from "./trash-columns";
import { trashRowId, type TrashItem } from "./trash-item";

export function TrashFiles({
  folders,
  files,
}: {
  folders: FolderRecord[];
  files: FileRecord[];
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isBulkRestoring, setIsBulkRestoring] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<TrashItem[] | null>(null);
  const [emptyOpen, setEmptyOpen] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);

  const items = useMemo<TrashItem[]>(
    () => [
      ...folders.map((record) => ({ kind: "folder" as const, record })),
      ...files.map((record) => ({ kind: "file" as const, record })),
    ],
    [folders, files],
  );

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
    async (item: TrashItem) => {
      if (busyId) return;

      const id = item.record.id;
      const label = item.kind === "folder" ? "folder" : "file";

      setBusyId(id);

      try {
        const result =
          item.kind === "folder"
            ? await restoreFolders([id])
            : await restoreFiles([id]);

        if (result.error || !result.ids?.includes(id)) {
          throw new Error(result.error ?? `Could not restore ${label}.`);
        }

        removeFromSelection([trashRowId(item)]);
        notifySuccess(
          item.kind === "folder" ? "Folder restored." : "File restored.",
          FILE_TOAST_ID,
        );
      } catch (error) {
        notifyError(
          error instanceof Error
            ? error.message
            : `Could not restore ${label}.`,
          FILE_TOAST_ID,
        );
      } finally {
        setBusyId(null);
      }
    },
    [busyId, removeFromSelection],
  );

  const handleDeleteForever = useCallback((item: TrashItem) => {
    setDeleteTargets([item]);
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
    data: items,
    columns,
    getRowId: trashRowId,
    state: { rowSelection, sorting },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
  });

  const selectedItems = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);
  const searchQuery =
    (table.getColumn("name")?.getFilterValue() as string | undefined) ?? "";
  const filteredCount = table.getFilteredRowModel().rows.length;
  const isBusy = isWorking || isBulkRestoring || busyId !== null;

  async function handleRestoreSelected() {
    const targets = selectedItems;

    if (!targets.length || isBusy) return;

    setIsBulkRestoring(true);

    const fileIds = targets
      .filter((item) => item.kind === "file")
      .map((item) => item.record.id);
    const folderIds = targets
      .filter((item) => item.kind === "folder")
      .map((item) => item.record.id);
    const [fileResult, folderResult] = await Promise.all([
      fileIds.length
        ? restoreFiles(fileIds).catch(() => ({
            error: "Could not restore file.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
      folderIds.length
        ? restoreFolders(folderIds).catch(() => ({
            error: "Could not restore folder.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
    ]);
    const restoredIds = new Set([
      ...(fileResult.ids ?? []),
      ...(folderResult.ids ?? []),
    ]);
    const restored = targets.filter((item) => restoredIds.has(item.record.id));
    const failed = targets.length - restored.length;

    setIsBulkRestoring(false);
    removeFromSelection(restored.map(trashRowId));

    if (failed > 0) {
      notifyError(
        restored.length === 0
          ? "No items were restored."
          : `${restored.length} of ${targets.length} items restored.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      restored.length === 1
        ? restored[0].kind === "folder"
          ? "Folder restored."
          : "File restored."
        : `${restored.length} items restored.`,
      FILE_TOAST_ID,
    );
  }

  async function confirmDeleteForever() {
    if (!deleteTargets || isWorking) return;

    const targets = deleteTargets;
    const fileIds = targets
      .filter((item) => item.kind === "file")
      .map((item) => item.record.id);
    const folderIds = targets
      .filter((item) => item.kind === "folder")
      .map((item) => item.record.id);

    setIsWorking(true);

    const [fileResult, folderResult] = await Promise.all([
      fileIds.length
        ? deleteFilesForever(fileIds).catch(() => ({
            error: "Could not delete file forever.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
      folderIds.length
        ? deleteFoldersForever(folderIds).catch(() => ({
            error: "Could not delete folder forever.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
    ]);
    const deletedIds = new Set([
      ...(fileResult.ids ?? []),
      ...(folderResult.ids ?? []),
    ]);
    const deleted = targets.filter((item) => deletedIds.has(item.record.id));
    const failed = targets.length - deleted.length;

    setIsWorking(false);

    if (deleted.length > 0) {
      void mutate("admin/storage", undefined, { revalidate: true });
      removeFromSelection(deleted.map(trashRowId));
    }

    setDeleteTargets(null);

    if (failed > 0) {
      notifyError(
        deleted.length === 0
          ? "No items were deleted."
          : `${deleted.length} of ${targets.length} items deleted forever.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      deleted.length === 1
        ? deleted[0].kind === "folder"
          ? "Folder deleted forever."
          : "File deleted forever."
        : `${deleted.length} items deleted forever.`,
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
  const deleteSingle = deleteCount === 1 ? deleteTargets?.[0] : null;

  return (
    <>
      <PageHeader
        icon={Trash2Icon}
        title="Trash"
        description="Files and folders you removed from My drive. Restore one to put it back, or delete it forever."
      />

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Trashed items</CardTitle>
          <CardDescription>
            {items.length} {items.length === 1 ? "item" : "items"} in the trash
          </CardDescription>
          <CardAction>
            <Button
              variant="destructive"
              size="sm"
              disabled={items.length === 0}
              onClick={() => setEmptyOpen(true)}
            >
              <Trash2Icon />
              Empty trash
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-2">
          {items.length === 0 ? (
            <DataTableEmptyState
              icon={<Trash2Icon />}
              title="Trash is empty"
              description="Files and folders you remove from My drive show up here."
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search trash"
                toolbarEnd={
                  selectedItems.length > 0 ? (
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
                        onClick={() => setDeleteTargets(selectedItems)}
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
                  <DataTablePagination table={table} itemLabel="item" />
                </>
              ) : (
                <DataTableNoResults
                  query={searchQuery}
                  onClear={() => table.getColumn("name")?.setFilterValue("")}
                  itemLabel="items"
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
                ? deleteSingle?.kind === "folder"
                  ? "Delete folder forever?"
                  : "Delete file forever?"
                : `Delete ${deleteCount} items forever?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteCount === 1
                ? deleteSingle?.kind === "folder"
                  ? `“${deleteSingle.record.name}” and everything inside it will be permanently deleted. This cannot be undone.`
                  : `“${deleteSingle?.record.name}” will be permanently deleted. This cannot be undone.`
                : `The ${deleteCount} selected items will be permanently deleted. This cannot be undone.`}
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
                  : `Delete ${deleteCount} items forever`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={emptyOpen} onOpenChange={setEmptyOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty the trash?</AlertDialogTitle>
            <AlertDialogDescription>
              All {items.length} {items.length === 1 ? "item" : "items"} in the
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
