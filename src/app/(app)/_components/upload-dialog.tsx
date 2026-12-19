"use client";

import {
  CheckIcon,
  FileWarningIcon,
  FolderPlusIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mutate } from "swr";

import { FileTypeIcon } from "@/components/file-icon";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import {
  cancelUploads,
  completeUploads,
  createUploads,
  ensureUploadFolders,
} from "@/app/(app)/actions";
import { formatBytes } from "@/lib/files/record";
import { postToStorage } from "@/lib/files/upload-client";
import {
  isUploadable,
  queueUploadItems,
  runUploadSession,
  updateUploadItem,
  uploadItemLabel,
  type UploadItem,
} from "@/lib/files/upload-session";
import {
  uploadEntryFromFile,
  type UploadEntry,
} from "@/lib/files/upload-entries";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import { useFileDrop } from "./use-file-drop";
import { Input } from "@/components/ui/input";

// React key only. crypto.randomUUID is unavailable over plain HTTP on a LAN IP,
// so a session counter is enough.
let pendingId = 0;
const nextId = () => `pending-${++pendingId}`;

type UploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maxFileSizeBytes: number;
  uploadConcurrency: number;
  folderId: string | null;
  folderName: string | null;
  initialFiles?: UploadEntry[];
};

function toUploadItems(
  entries: UploadEntry[],
  maxFileSizeBytes: number,
): UploadItem[] {
  return entries.map(({ file, directory }) =>
    file.size < 1
      ? {
          id: nextId(),
          file,
          directory,
          status: "rejected" as const,
          progress: 0,
          loadedBytes: 0,
          error: "File is empty.",
        }
      : file.size > maxFileSizeBytes
        ? {
            id: nextId(),
            file,
            directory,
            status: "rejected" as const,
            progress: 0,
            loadedBytes: 0,
            error: `File is larger than ${formatBytes(maxFileSizeBytes)}.`,
          }
        : {
            id: nextId(),
            file,
            directory,
            status: "idle" as const,
            progress: 0,
            loadedBytes: 0,
          },
  );
}

const UPLOAD_TOAST_ID = "upload-dialog";

function EmptySelection({ folderName }: { folderName: string | null }) {
  return (
    <Empty className="border py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UploadIcon />
        </EmptyMedia>
        <EmptyTitle>No files selected</EmptyTitle>
        <EmptyDescription>
          Drag files or folders here or add them from your device to upload them
          to {folderName ? `“${folderName}”` : "My drive"}.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type UploadItemRowProps = {
  item: UploadItem;
  isUploading: boolean;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
};

function UploadItemRow({
  item,
  isUploading,
  onRemove,
  onRetry,
}: UploadItemRowProps) {
  const isActive = item.status === "uploading";
  const isComplete = isActive && item.progress >= 100;
  const isDone = item.status === "done";
  const isFailed = item.status === "error" || item.status === "rejected";
  const showCheck = isDone || isComplete;
  const label = uploadItemLabel(item);

  return (
    <Attachment
      state={
        item.status === "rejected"
          ? "error"
          : item.status === "queued" || item.status === "idle"
            ? "idle"
            : item.status
      }
      size="sm"
      className="w-full"
    >
      <AttachmentMedia>
        {isActive && !isComplete ? (
          <Spinner />
        ) : showCheck ? (
          <CheckIcon />
        ) : isFailed ? (
          <FileWarningIcon />
        ) : (
          <FileTypeIcon mimeType={item.file.type} />
        )}
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle title={label}>{label}</AttachmentTitle>
        <AttachmentDescription>
          {isFailed
            ? item.error
            : showCheck
              ? `Uploaded · ${formatBytes(item.file.size)}`
              : isActive
                ? `${formatBytes(item.loadedBytes)} of ${formatBytes(item.file.size)} (${item.progress}%)`
                : item.status === "queued"
                  ? `Queued · ${formatBytes(item.file.size)}`
                  : `Ready to upload · ${formatBytes(item.file.size)}`}
        </AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        {item.status === "error" ? (
          <AttachmentAction
            aria-label={`Retry ${label}`}
            disabled={isUploading}
            onClick={() => onRetry(item.id)}
          >
            <RefreshCwIcon />
          </AttachmentAction>
        ) : null}
        <AttachmentAction
          aria-label={`Remove ${label}`}
          disabled={isActive || item.status === "queued"}
          onClick={() => onRemove(item.id)}
        >
          <XIcon />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  );
}

type UploadItemListProps = {
  pending: UploadItem[];
  isUploading: boolean;
  folderName: string | null;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
};

function UploadItemList({
  pending,
  isUploading,
  folderName,
  onRemove,
  onRetry,
}: UploadItemListProps) {
  if (pending.length === 0) {
    return <EmptySelection folderName={folderName} />;
  }

  return (
    <AttachmentGroup className="max-h-64 flex-wrap overflow-x-hidden overflow-y-auto">
      {pending.map((item) => (
        <UploadItemRow
          key={item.id}
          item={item}
          isUploading={isUploading}
          onRemove={onRemove}
          onRetry={onRetry}
        />
      ))}
    </AttachmentGroup>
  );
}

type UploadActionsProps = {
  isUploading: boolean;
  canUpload: boolean;
  fileCount: number;
  onUpload: () => void;
};

function UploadActions({
  isUploading,
  canUpload,
  fileCount,
  onUpload,
}: UploadActionsProps) {
  return (
    <DialogFooter>
      <DialogClose render={<Button variant="outline" disabled={isUploading} />}>
        Cancel
      </DialogClose>
      <Button onClick={onUpload} disabled={!canUpload}>
        {isUploading ? (
          <Loader2Icon data-icon="inline-start" className="animate-spin" />
        ) : (
          <UploadIcon data-icon="inline-start" />
        )}
        {isUploading
          ? "Uploading…"
          : fileCount > 1
            ? `Upload ${fileCount} files`
            : "Upload"}
      </Button>
    </DialogFooter>
  );
}

export function UploadDialog({
  open,
  onOpenChange,
  maxFileSizeBytes,
  uploadConcurrency,
  folderId,
  folderName,
  initialFiles,
}: UploadDialogProps) {
  const [pending, setPending] = useState<UploadItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const seededRef = useRef<UploadEntry[] | null>(null);

  const isUploading = pending.some(
    (item) => item.status === "uploading" || item.status === "queued",
  );
  const uploadableCount = pending.filter(isUploadable).length;
  const canUpload = uploadableCount > 0 && !isUploading;

  // The zone stays active while uploading so a dropped file cannot navigate the
  // browser away mid-upload; the drop is then ignored and the overlay hidden.
  const drop = useFileDrop((entries) => {
    if (isUploading) return;
    setPending((current) => [
      ...current,
      ...toUploadItems(entries, maxFileSizeBytes),
    ]);
  });

  useEffect(() => {
    if (!open || !initialFiles?.length || seededRef.current === initialFiles) {
      return;
    }

    seededRef.current = initialFiles;
    setPending((current) => [
      ...current,
      ...toUploadItems(initialFiles, maxFileSizeBytes),
    ]);
  }, [open, initialFiles, maxFileSizeBytes]);

  function handleOpenChange(next: boolean) {
    if (!next && isUploading) return;
    if (!next) setPending([]);
    onOpenChange(next);
  }

  function addEntries(entries: UploadEntry[]) {
    if (!entries.length) return;

    setPending((current) => [
      ...current,
      ...toUploadItems(entries, maxFileSizeBytes),
    ]);
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;

    addEntries(Array.from(list).map(uploadEntryFromFile));
  }

  function removeFile(id: string) {
    setPending((current) => current.filter((item) => item.id !== id));
  }

  async function uploadFiles(onlyIds?: Set<string>) {
    const targets = pending.filter(
      (item) => isUploadable(item) && (!onlyIds || onlyIds.has(item.id)),
    );
    if (!targets.length) return;

    const targetIds = new Set(targets.map((target) => target.id));
    const hasOtherUploadable = pending.some(
      (entry) => !targetIds.has(entry.id) && isUploadable(entry),
    );

    setPending((current) => queueUploadItems(current, targetIds));

    const { uploaded } = await runUploadSession({
      targets,
      folderId,
      uploadConcurrency,
      onUpdate: (id, patch) =>
        setPending((current) => updateUploadItem(current, id, patch)),
      ensureUploadFolders,
      createUploads,
      completeUploads,
      cancelUploads,
      postToStorage,
    });

    if (uploaded > 0) {
      void mutate("admin/storage", undefined, { revalidate: true });
    }

    if (uploaded === targets.length) {
      notifySuccess(
        uploaded === 1 ? "1 file uploaded." : `${uploaded} files uploaded.`,
        UPLOAD_TOAST_ID,
      );

      if (!hasOtherUploadable) {
        setPending([]);
        onOpenChange(false);
      }
    } else {
      notifyError(
        uploaded === 0
          ? "No files were uploaded."
          : `${uploaded} of ${targets.length} files uploaded.`,
        UPLOAD_TOAST_ID,
      );
    }
  }

  function retryFile(id: string) {
    void uploadFiles(new Set([id]));
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      disablePointerDismissal={isUploading}
    >
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!isUploading}
        {...drop.handlers}
      >
        <DialogHeader>
          <DialogTitle>Upload files</DialogTitle>
          <DialogDescription>
            Drag files or folders here or add them from your device, then start
            the upload
            {folderName ? ` to “${folderName}”` : ""}.
          </DialogDescription>
        </DialogHeader>

        <Input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <Input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          hidden
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />

        <UploadItemList
          pending={pending}
          isUploading={isUploading}
          folderName={folderName}
          onRemove={removeFile}
          onRetry={retryFile}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            <PlusIcon data-icon="inline-start" />
            Add files
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => folderInputRef.current?.click()}
          >
            <FolderPlusIcon data-icon="inline-start" />
            Add folder
          </Button>
        </div>

        <UploadActions
          isUploading={isUploading}
          canUpload={canUpload}
          fileCount={uploadableCount}
          onUpload={() => void uploadFiles()}
        />

        {drop.isDragging && !isUploading ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-primary bg-popover/95 text-sm font-medium">
            <UploadIcon className="size-5 text-muted-foreground" />
            Drop files or folders here
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
