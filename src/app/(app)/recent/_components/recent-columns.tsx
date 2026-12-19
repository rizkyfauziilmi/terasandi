"use client";

import { createColumnHelper } from "@tanstack/react-table";
import Link from "next/link";

import {
  createDataTableSelectColumn,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import { FileLocation } from "@/app/(app)/_components/file-location";
import { FileTypeIcon } from "@/components/file-icon";
import type { FolderRecord } from "@/lib/files/folder";
import { FILE_DATE_FORMAT, type FileRecord } from "@/lib/files/record";

const columnHelper = createColumnHelper<DataTableFeatures, FileRecord>();

export function createRecentFileColumns(folders: FolderRecord[]) {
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
    columnHelper.accessor(
      (row) => new Date(row.lastViewedAt ?? row.createdAt).getTime(),
      {
        id: "lastOpened",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Last opened" />
        ),
        cell: ({ row }) =>
          FILE_DATE_FORMAT.format(
            new Date(row.original.lastViewedAt ?? row.original.createdAt),
          ),
        meta: { label: "Last opened", cellClassName: "text-muted-foreground" },
      },
    ),
  ]);
}
