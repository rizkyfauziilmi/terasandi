"use client";

import { LinkIcon, Share2Icon, UnlinkIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import { revokeShares } from "@/app/(app)/actions";
import { ShareDialog } from "@/app/(app)/_components/share-dialog";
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
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { FolderRecord } from "@/lib/files/folder";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { createSharedLinkColumns } from "./shared-columns";

export function SharedLinks({
  files,
  folders,
}: {
  files: FileRecord[];
  folders: FolderRecord[];
}) {
  const [shareTarget, setShareTarget] = useState<FileRecord | null>(null);
  const [revokeTargets, setRevokeTargets] = useState<FileRecord[] | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const handleManage = useCallback(
    (file: FileRecord) => setShareTarget(file),
    [],
  );
  const columns = useMemo(
    () => createSharedLinkColumns(handleManage, folders),
    [handleManage, folders],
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
  const revokeCount = revokeTargets?.length ?? 0;

  async function confirmRevoke() {
    if (!revokeTargets || isRevoking) return;

    const targets = revokeTargets;

    setIsRevoking(true);

    const result = await revokeShares(targets.map((target) => target.id)).catch(
      () => ({ error: "Could not revoke the link.", ids: [] }),
    );
    const revokedIds = new Set(result.ids ?? []);
    const revoked = targets.filter((target) => revokedIds.has(target.id));
    const failed = targets.length - revoked.length;

    setIsRevoking(false);
    setRevokeTargets(null);
    setRowSelection((current) => {
      const next = { ...current };

      for (const file of revoked) {
        delete next[file.id];
      }

      return next;
    });

    if (failed > 0) {
      notifyError(
        revoked.length === 0
          ? "No links were revoked."
          : `${revoked.length} of ${targets.length} links revoked.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      revoked.length === 1
        ? "Public link revoked."
        : `${revoked.length} links revoked.`,
      FILE_TOAST_ID,
    );
  }

  return (
    <>
      <PageHeader
        icon={Share2Icon}
        title="Shared"
        description="Files with a public link. Manage expiry or revoke links here."
      />

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Shared files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "file" : "files"} with a public
            link
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-2">
          {files.length === 0 ? (
            <DataTableEmptyState
              icon={<LinkIcon />}
              title="No shared links yet"
              description="Open a file's Share dialog from My drive to create a public link."
            />
          ) : (
            <>
              <DataTableToolbar
                table={table}
                searchColumn="name"
                searchPlaceholder="Search shared files"
                toolbarEnd={
                  selectedFiles.length > 0 ? (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={isRevoking}
                      onClick={() => setRevokeTargets(selectedFiles)}
                    >
                      <UnlinkIcon />
                      {selectedFiles.length === 1
                        ? "Revoke link"
                        : "Revoke links"}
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

      <AlertDialog
        open={revokeTargets !== null}
        onOpenChange={(open) => {
          if (!open && !isRevoking) setRevokeTargets(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {revokeCount === 1
                ? "Revoke public link?"
                : `Revoke ${revokeCount} public links?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {revokeCount === 1
                ? `The link to “${revokeTargets?.[0].name}” will stop working immediately. The file stays in your drive and stays private.`
                : `The ${revokeCount} selected links will stop working immediately. The files stay in your drive and stay private.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRevoking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isRevoking}
              onClick={confirmRevoke}
            >
              {isRevoking
                ? "Revoking…"
                : revokeCount === 1
                  ? "Revoke link"
                  : `Revoke ${revokeCount} links`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
    </>
  );
}
