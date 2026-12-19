"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { StarIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { setStarred } from "@/app/(app)/actions";
import { FileLocation } from "@/app/(app)/_components/file-location";
import {
  createDataTableSelectColumn,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import { FileTypeIcon } from "@/components/file-icon";
import { Button } from "@/components/ui/button";
import type { FolderRecord } from "@/lib/files/folder";
import {
  FILE_DATE_FORMAT,
  FILE_TOAST_ID,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

function StarredFileActions({ file }: { file: FileRecord }) {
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
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, FileRecord>();

export function createStarredFileColumns(folders: FolderRecord[]) {
  return columnHelper.columns([
    createDataTableSelectColumn(columnHelper, {
      label: "Select all files on this page",
      getRowLabel: (file) => file.name,
    }),
    columnHelper.accessor("name", {
      filterFn: "includesString",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Name" />
      ),
      cell: ({ row }) => {
        const file = row.original;

        return (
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
        );
      },
      meta: {
        label: "Name",
        headerClassName: "pl-4",
        cellClassName: "max-w-0 py-2 pl-4",
      },
    }),
    columnHelper.accessor("folderId", {
      id: "location",
      enableSorting: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Location" />
      ),
      cell: ({ row }) => (
        <FileLocation folderId={row.original.folderId} folders={folders} />
      ),
      meta: { label: "Location", cellClassName: "max-w-48" },
    }),
    columnHelper.accessor((row) => new Date(row.updatedAt).getTime(), {
      id: "updatedAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Modified" />
      ),
      cell: ({ row }) =>
        FILE_DATE_FORMAT.format(new Date(row.original.updatedAt)),
      meta: { label: "Modified", cellClassName: "text-muted-foreground" },
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <StarredFileActions file={row.original} />,
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
