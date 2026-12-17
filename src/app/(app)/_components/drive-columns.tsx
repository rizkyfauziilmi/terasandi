"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  DownloadIcon,
  EyeIcon,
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

export type DriveColumnActions = {
  onRename: (file: FileRecord) => void;
  onShare: (file: FileRecord) => void;
  onStar: (file: FileRecord, starred: boolean) => void;
  onDelete: (file: FileRecord) => void;
};

function DriveRowActions({
  file,
  onRename,
  onShare,
  onStar,
  onDelete,
}: DriveColumnActions & { file: FileRecord }) {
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
        <DropdownMenuItem onClick={() => onRename(file)}>
          <PencilIcon />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onShare(file)}>
          <Share2Icon />
          Share
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onStar(file, !file.starredAt)}>
          <StarIcon className={file.starredAt ? "fill-current" : undefined} />
          {file.starredAt ? "Remove from starred" : "Add to starred"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(file)}>
          <Trash2Icon />
          Move to trash
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, FileRecord>();

export function createDriveFileColumns(actions: DriveColumnActions) {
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
    columnHelper.accessor((row) => new Date(row.updatedAt).getTime(), {
      id: "updatedAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Modified" />
      ),
      cell: ({ row }) =>
        FILE_DATE_FORMAT.format(new Date(row.original.updatedAt)),
      meta: {
        label: "Modified",
        headerClassName: "hidden sm:table-cell",
        cellClassName: "hidden text-muted-foreground sm:table-cell",
      },
    }),
    columnHelper.accessor("size", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Size" />
      ),
      cell: ({ row }) => formatBytes(row.original.size),
      meta: {
        label: "Size",
        headerClassName: "hidden md:table-cell",
        cellClassName:
          "hidden text-muted-foreground tabular-nums md:table-cell",
      },
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <DriveRowActions file={row.original} {...actions} />,
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
