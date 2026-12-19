"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  DownloadIcon,
  EyeIcon,
  FolderIcon,
  FolderInputIcon,
  FolderOpenIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Share2Icon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";

import { createDownloadUrl } from "@/app/(app)/actions";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FILE_DATE_FORMAT,
  FILE_TOAST_ID,
  formatBytes,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError } from "@/lib/ui/notify";

import type { DriveItem } from "./drive-item";

export type DriveColumnActions = {
  onRename: (item: DriveItem) => void;
  onShare: (file: FileRecord) => void;
  onStar: (file: FileRecord, starred: boolean) => void;
  onMove: (item: DriveItem) => void;
  onDelete: (item: DriveItem) => void;
};

function DriveRowActions({
  item,
  onRename,
  onShare,
  onStar,
  onMove,
  onDelete,
}: DriveColumnActions & { item: DriveItem }) {
  if (item.kind === "folder") {
    const folder = item.record;

    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Actions for ${folder.name}`}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem render={<Link href={`/?folder=${folder.id}`} />}>
            <FolderOpenIcon />
            Open
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<a href={`/api/folders/${folder.id}/download`} download />}
          >
            <DownloadIcon />
            Download as ZIP
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onRename(item)}>
            <PencilIcon />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onMove(item)}>
            <FolderInputIcon />
            Move to…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => onDelete(item)}
          >
            <Trash2Icon />
            Move to trash
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const file = item.record;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Actions for ${file.name}`}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem render={<Link href={`/files/${file.id}/preview`} />}>
          <EyeIcon />
          Preview
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={async () => {
            const result = await createDownloadUrl(file.id).catch(() => null);

            if (!result?.url) {
              notifyError(
                result?.error ?? "Could not download file.",
                FILE_TOAST_ID,
              );
              return;
            }

            window.location.assign(result.url);
          }}
        >
          <DownloadIcon />
          Download
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onRename(item)}>
          <PencilIcon />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onShare(file)}>
          <Share2Icon />
          Share
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove(item)}>
          <FolderInputIcon />
          Move to…
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onStar(file, !file.starredAt)}>
          <StarIcon className={file.starredAt ? "fill-current" : undefined} />
          {file.starredAt ? "Remove from starred" : "Add to starred"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(item)}>
          <Trash2Icon />
          Move to trash
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, DriveItem>();

export function createDriveFileColumns(actions: DriveColumnActions) {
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

        if (item.kind === "folder") {
          return (
            <div className="flex items-center gap-2">
              <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
              <Link
                href={`/?folder=${item.record.id}`}
                className="truncate font-medium hover:underline"
                title={item.record.name}
              >
                {item.record.name}
              </Link>
            </div>
          );
        }

        const file = item.record;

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
            {file.starredAt ? (
              <StarIcon
                role="img"
                aria-label="Starred"
                className="size-3.5 shrink-0 fill-current text-muted-foreground"
              />
            ) : null}
          </div>
        );
      },
      meta: { label: "Name", cellClassName: "max-w-0 py-2" },
    }),
    columnHelper.accessor((item) => new Date(item.record.updatedAt).getTime(), {
      id: "updatedAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Modified" />
      ),
      cell: ({ row }) =>
        FILE_DATE_FORMAT.format(new Date(row.original.record.updatedAt)),
      meta: {
        label: "Modified",
        headerClassName: "hidden sm:table-cell",
        cellClassName: "hidden text-muted-foreground sm:table-cell",
      },
    }),
    columnHelper.accessor(
      (item) =>
        item.kind === "file" ? item.record.size : item.record.fileCount,
      {
        id: "size",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Size" />
        ),
        cell: ({ row }) => {
          const item = row.original;

          if (item.kind === "file") {
            return formatBytes(item.record.size);
          }

          const count = item.record.fileCount;

          return `${count} ${count === 1 ? "file" : "files"}`;
        },
        meta: {
          label: "Size",
          headerClassName: "hidden md:table-cell",
          cellClassName:
            "hidden text-muted-foreground tabular-nums md:table-cell",
        },
      },
    ),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <DriveRowActions item={row.original} {...actions} />,
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
