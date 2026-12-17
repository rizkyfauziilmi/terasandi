"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { MoreHorizontalIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";

import {
  createDataTableSelectColumn,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import { FileTypeIcon } from "@/components/file-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FILE_DATE_FORMAT, type FileRecord } from "@/lib/files/record";

function TrashFileActions({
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
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, FileRecord>();

export function createTrashFileColumns({
  busyId,
  onRestore,
  onDeleteForever,
}: {
  busyId: string | null;
  onRestore: (file: FileRecord) => void;
  onDeleteForever: (file: FileRecord) => void;
}) {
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
            <span className="truncate" title={file.name}>
              {file.name}
            </span>
          </div>
        );
      },
      meta: {
        label: "Name",
        headerClassName: "pl-4",
        cellClassName: "max-w-0 py-2 pl-4",
      },
    }),
    columnHelper.accessor(
      (row) => (row.deletedAt ? new Date(row.deletedAt).getTime() : 0),
      {
        id: "deletedAt",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Deleted" />
        ),
        cell: ({ row }) =>
          row.original.deletedAt
            ? FILE_DATE_FORMAT.format(new Date(row.original.deletedAt))
            : "—",
        meta: { label: "Deleted", cellClassName: "text-muted-foreground" },
      },
    ),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <TrashFileActions
          file={row.original}
          isBusy={busyId === row.original.id}
          onRestore={onRestore}
          onDeleteForever={onDeleteForever}
        />
      ),
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
