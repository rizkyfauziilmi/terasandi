"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { CheckIcon, CopyIcon, LinkIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { FileLocation } from "@/app/(app)/_components/file-location";
import {
  createDataTableSelectColumn,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import { FileTypeIcon } from "@/components/file-icon";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/ui/clipboard";
import type { FolderRecord } from "@/lib/files/folder";
import {
  FILE_TOAST_ID,
  shareExpiryLabel,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

function SharedLinkActions({
  file,
  onManage,
}: {
  file: FileRecord;
  onManage: (file: FileRecord) => void;
}) {
  const [copied, setCopied] = useState(false);
  const expiry = shareExpiryLabel(file.shareExpiresAt);
  const expired = expiry.startsWith("Expired");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!file.shareToken) return;

    const expiredNow =
      file.shareExpiresAt !== null &&
      new Date(file.shareExpiresAt).getTime() <= Date.now();

    if (expiredNow) {
      notifyError(
        "Link expired. Pick a new expiry before copying it.",
        FILE_TOAST_ID,
      );
      return;
    }

    try {
      await copyText(`${window.location.origin}/s/${file.shareToken}`);
      setCopied(true);
      notifySuccess("Link copied.", FILE_TOAST_ID);
    } catch {
      notifyError("Could not copy link.", FILE_TOAST_ID);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={copied ? "Copied" : `Copy link to ${file.name}`}
        disabled={expired}
        onClick={handleCopy}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
      <Button variant="outline" size="xs" onClick={() => onManage(file)}>
        <LinkIcon />
        Manage
      </Button>
    </div>
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, FileRecord>();

export function createSharedLinkColumns(
  onManage: (file: FileRecord) => void,
  folders: FolderRecord[],
) {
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
            {file.sharePassword ? (
              <LockIcon
                className="size-3 shrink-0 text-muted-foreground"
                aria-label="Password protected"
              />
            ) : null}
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
      (row) =>
        row.shareExpiresAt
          ? new Date(row.shareExpiresAt).getTime()
          : Number.MAX_SAFE_INTEGER,
      {
        id: "shareExpiresAt",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Expired at" />
        ),
        cell: ({ row }) => {
          const expiry = shareExpiryLabel(row.original.shareExpiresAt);
          const expired = expiry.startsWith("Expired");

          return (
            <span
              className={expired ? "text-destructive" : "text-muted-foreground"}
            >
              {expiry}
            </span>
          );
        },
        meta: { label: "Expired at" },
      },
    ),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <SharedLinkActions file={row.original} onManage={onManage} />
      ),
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
