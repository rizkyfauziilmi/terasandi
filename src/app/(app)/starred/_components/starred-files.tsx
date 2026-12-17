"use client";

import { StarIcon, StarOffIcon } from "lucide-react";
import { useState } from "react";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import { setStarred } from "@/app/(app)/actions";
import {
  DataTable,
  DataTableEmptyState,
  DataTableNoResults,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { starredFileColumns } from "./starred-columns";

export function StarredFiles({ files }: { files: FileRecord[] }) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useDataTable({
    data: files,
    columns: starredFileColumns,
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

  async function handleRemoveSelected() {
    const targets = selectedFiles;

    if (!targets.length || isRemoving) return;

    setIsRemoving(true);

    const results = await Promise.all(
      targets.map((target) =>
        setStarred(target.id, false).catch(() => ({
          error: "Could not remove from starred.",
        })),
      ),
    );
    const removed = targets.filter((_, index) => !results[index].error);
    const failed = targets.length - removed.length;

    setIsRemoving(false);
    setRowSelection((current) => {
      const next = { ...current };

      for (const file of removed) {
        delete next[file.id];
      }

      return next;
    });

    if (failed > 0) {
      notifyError(
        removed.length === 0
          ? "No files were removed from starred."
          : `${removed.length} of ${targets.length} files removed from starred.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      removed.length === 1
        ? "Removed from starred."
        : `${removed.length} files removed from starred.`,
      FILE_TOAST_ID,
    );
  }

  return (
    <>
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

        <CardContent className="flex flex-col gap-3 px-2">
          {files.length === 0 ? (
            <DataTableEmptyState
              icon={<StarIcon />}
              title="No starred files yet"
              description="Open a file's menu in My drive and choose Add to starred."
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search starred files"
                toolbarEnd={
                  selectedFiles.length > 0 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRemoving}
                      onClick={() => void handleRemoveSelected()}
                    >
                      <StarOffIcon />
                      Remove from starred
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
    </>
  );
}
