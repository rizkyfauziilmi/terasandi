"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  FolderIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";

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
import { FILE_DATE_FORMAT } from "@/lib/files/record";

import type { TrashItem } from "./trash-item";

function TrashItemActions({
  item,
  isBusy,
  onRestore,
  onDeleteForever,
}: {
  item: TrashItem;
  isBusy: boolean;
  onRestore: (item: TrashItem) => void;
  onDeleteForever: (item: TrashItem) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Actions for ${item.record.name}`}
            disabled={isBusy}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem disabled={isBusy} onClick={() => onRestore(item)}>
          <RotateCcwIcon />
          Restore
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          disabled={isBusy}
          onClick={() => onDeleteForever(item)}
        >
          <Trash2Icon />
          Delete forever
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, TrashItem>();

export function createTrashFileColumns({
  busyId,
  onRestore,
  onDeleteForever,
}: {
  busyId: string | null;
  onRestore: (item: TrashItem) => void;
  onDeleteForever: (item: TrashItem) => void;
}) {
  return columnHelper.columns([
    createDataTableSelectColumn(columnHelper, {
      label: "Select all items on this page",
      getRowLabel: (item) => item.record.name,
    }),
    columnHelper.accessor((item) => item.record.name, {
      id: "name",
      filterFn: "includesString",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Name" />
      ),
      cell: ({ row }) => {
        const item = row.original;

        return (
          <div className="flex items-center gap-2">
            {item.kind === "folder" ? (
              <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
            ) : (
              <FileTypeIcon
                mimeType={item.record.mimeType}
                className="size-4 shrink-0 text-muted-foreground"
              />
            )}
            <span className="truncate" title={item.record.name}>
              {item.record.name}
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
      (item) =>
        item.record.deletedAt ? new Date(item.record.deletedAt).getTime() : 0,
      {
        id: "deletedAt",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Deleted" />
        ),
        cell: ({ row }) =>
          row.original.record.deletedAt
            ? FILE_DATE_FORMAT.format(new Date(row.original.record.deletedAt))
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
        <TrashItemActions
          item={row.original}
          isBusy={busyId === row.original.record.id}
          onRestore={onRestore}
          onDeleteForever={onDeleteForever}
        />
      ),
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
