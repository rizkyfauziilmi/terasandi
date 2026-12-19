"use client";

import { ClockIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import { trashFiles } from "@/app/(app)/actions";
import { MoveToTrashDialog } from "@/app/(app)/_components/move-to-trash-dialog";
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
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { FolderRecord } from "@/lib/files/folder";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { createRecentFileColumns } from "./recent-columns";

export function RecentFiles({
  files,
  folders,
}: {
  files: FileRecord[];
  folders: FolderRecord[];
}) {
  const [deleteTargets, setDeleteTargets] = useState<FileRecord[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const columns = useMemo(() => createRecentFileColumns(folders), [folders]);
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

      for (const file of trashed) {
        delete next[file.id];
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
    <>
      <PageHeader
        icon={ClockIcon}
        title="Recent"
        description="Files you opened or uploaded most recently."
      />

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Recent files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "file" : "files"}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-2">
          {files.length === 0 ? (
            <DataTableEmptyState
              icon={<ClockIcon />}
              title="No recent files yet"
              description="Upload a file or open one from My drive to see it here."
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search recent files"
                toolbarEnd={
                  selectedFiles.length > 0 ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => setDeleteTargets(selectedFiles)}
                    >
                      <Trash2Icon />
                      Move to trash
                    </Button>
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

      <MoveToTrashDialog
        targets={
          deleteTargets?.map((file) => ({
            id: file.id,
            name: file.name,
            kind: "file" as const,
          })) ?? null
        }
        pending={isDeleting}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTargets(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
