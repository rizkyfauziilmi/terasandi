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
import pMap from "p-map";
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
  uploadEntryFromFile,
  type UploadEntry,
} from "@/lib/files/upload-entries";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import { useFileDrop } from "./use-file-drop";
import { Input } from "@/components/ui/input";

type UploadStatus =
  "idle" | "queued" | "uploading" | "done" | "error" | "rejected";

type PendingFile = {
  id: string;
  file: File;
  directory: string[];
  status: UploadStatus;
  progress: number;
  loadedBytes: number;
  error?: string;
};

function pendingLabel(item: Pick<PendingFile, "file" | "directory">) {
  return [...item.directory, item.file.name].join("/");
}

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

function toPendingFiles(
  entries: UploadEntry[],
  maxFileSizeBytes: number,
): PendingFile[] {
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

// Bytes go straight to storage with the presigned POST; the app server only
// signs the URLs and records metadata afterwards.
type AcceptedUpload = {
  target: PendingFile;
  id: string;
  name: string;
  url: string;
  fields: Record<string, string>;
  folderId: string | null;
};

const UPLOAD_TOAST_ID = "upload-dialog";

function isUploadable(item: PendingFile) {
  return item.status === "idle" || item.status === "error";
}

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

type PendingFileRowProps = {
  item: PendingFile;
  isUploading: boolean;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
};

function PendingFileRow({
  item,
  isUploading,
  onRemove,
  onRetry,
}: PendingFileRowProps) {
  const isActive = item.status === "uploading";
  const isComplete = isActive && item.progress >= 100;
  const isDone = item.status === "done";
  const isFailed = item.status === "error" || item.status === "rejected";
  const showCheck = isDone || isComplete;
  const label = pendingLabel(item);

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

type PendingFileListProps = {
  pending: PendingFile[];
  isUploading: boolean;
  folderName: string | null;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
};

function PendingFileList({
  pending,
  isUploading,
  folderName,
  onRemove,
  onRetry,
}: PendingFileListProps) {
  if (pending.length === 0) {
    return <EmptySelection folderName={folderName} />;
  }

  return (
    <AttachmentGroup className="max-h-64 flex-wrap overflow-x-hidden overflow-y-auto">
      {pending.map((item) => (
        <PendingFileRow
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
  const [pending, setPending] = useState<PendingFile[]>([]);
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
      ...toPendingFiles(entries, maxFileSizeBytes),
    ]);
  });

  useEffect(() => {
    if (!open || !initialFiles?.length || seededRef.current === initialFiles) {
      return;
    }

    seededRef.current = initialFiles;
    setPending((current) => [
      ...current,
      ...toPendingFiles(initialFiles, maxFileSizeBytes),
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
      ...toPendingFiles(entries, maxFileSizeBytes),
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

    setPending((current) =>
      current.map((entry) =>
        targetIds.has(entry.id)
          ? {
              ...entry,
              status: "queued",
              progress: 0,
              loadedBytes: 0,
              error: undefined,
            }
          : entry,
      ),
    );

    function updateEntry(
      id: string,
      patch: Partial<
        Pick<PendingFile, "status" | "progress" | "loadedBytes" | "error">
      >,
    ) {
      setPending((current) =>
        current.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      );
    }

    let uploaded = 0;
    const folderPathKeys = new Map<string, number>();
    const folderPaths: string[][] = [];

    for (const target of targets) {
      if (!target.directory.length) continue;

      const key = JSON.stringify(target.directory);

      if (!folderPathKeys.has(key)) {
        folderPathKeys.set(key, folderPaths.length);
        folderPaths.push(target.directory);
      }
    }

    const folderIdsByKey = new Map<string, string>();

    if (folderPaths.length) {
      try {
        const ensured = await ensureUploadFolders(folderId, folderPaths);

        if (ensured.error || !ensured.folderIds) {
          throw new Error(ensured.error ?? "Could not create upload folders.");
        }

        folderPaths.forEach((path, index) => {
          const id = ensured.folderIds?.[index];

          if (id) {
            folderIdsByKey.set(JSON.stringify(path), id);
          }
        });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not create upload folders.";

        for (const target of targets) {
          updateEntry(target.id, {
            status: "error",
            progress: 0,
            loadedBytes: 0,
            error: `${pendingLabel(target)}: ${message}`,
          });
        }

        notifyError("No files were uploaded.", UPLOAD_TOAST_ID);
        return;
      }
    }

    const groups = new Map<string | null, PendingFile[]>();

    for (const target of targets) {
      const targetFolderId = target.directory.length
        ? folderIdsByKey.get(JSON.stringify(target.directory))
        : folderId;

      if (targetFolderId === undefined) {
        updateEntry(target.id, {
          status: "error",
          progress: 0,
          loadedBytes: 0,
          error: `${pendingLabel(target)}: Could not create upload folders.`,
        });
        continue;
      }

      const group = groups.get(targetFolderId) ?? [];
      group.push(target);
      groups.set(targetFolderId, group);
    }

    const accepted: AcceptedUpload[] = [];

    for (const [targetFolderId, groupTargets] of groups) {
      let created: Awaited<ReturnType<typeof createUploads>>;

      try {
        created = await createUploads(
          groupTargets.map((target) => ({
            name: target.file.name,
            size: target.file.size,
          })),
          targetFolderId,
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Could not start upload.";

        for (const target of groupTargets) {
          updateEntry(target.id, {
            status: "error",
            progress: 0,
            loadedBytes: 0,
            error: `${pendingLabel(target)}: ${message}`,
          });
        }

        continue;
      }

      groupTargets.forEach((target, index) => {
        const result = created.results?.[index];

        if (
          !result ||
          result.error ||
          !result.id ||
          !result.url ||
          !result.fields
        ) {
          updateEntry(target.id, {
            status: "error",
            progress: 0,
            loadedBytes: 0,
            error: `${pendingLabel(target)}: ${
              result?.error ?? created.error ?? "Could not start upload."
            }`,
          });
          return;
        }

        accepted.push({
          target,
          id: result.id,
          name: result.name ?? target.file.name,
          url: result.url,
          fields: result.fields,
          folderId: targetFolderId,
        });
      });
    }

    const posted = await pMap(
      accepted,
      async (item) => {
        updateEntry(item.target.id, {
          status: "uploading",
          progress: 0,
          loadedBytes: 0,
        });

        const postError = await postToStorage(
          item.url,
          item.fields,
          item.target.file,
          (progress, loadedBytes) =>
            updateEntry(item.target.id, { progress, loadedBytes }),
        ).catch(() => `Could not upload ${pendingLabel(item.target)}.`);

        return { item, postError };
      },
      { concurrency: uploadConcurrency },
    );

    const failedPostIds: string[] = [];
    const toComplete: AcceptedUpload[] = [];

    for (const entry of posted) {
      if (entry.postError) {
        failedPostIds.push(entry.item.id);
        updateEntry(entry.item.target.id, {
          status: "error",
          progress: 0,
          loadedBytes: 0,
          error: entry.postError,
        });
      } else {
        toComplete.push(entry.item);
      }
    }

    if (failedPostIds.length) {
      await cancelUploads(failedPostIds).catch(() => {});
    }

    if (toComplete.length) {
      const completeGroups = new Map<string | null, AcceptedUpload[]>();

      for (const item of toComplete) {
        const group = completeGroups.get(item.folderId) ?? [];
        group.push(item);
        completeGroups.set(item.folderId, group);
      }

      for (const [targetFolderId, group] of completeGroups) {
        try {
          const completed = await completeUploads(
            group.map((item) => ({ id: item.id, name: item.name })),
            targetFolderId,
          );

          group.forEach((item, index) => {
            const result = completed.results?.[index];

            if (!result || result.error) {
              updateEntry(item.target.id, {
                status: "error",
                progress: 0,
                loadedBytes: 0,
                error: `${pendingLabel(item.target)}: ${
                  result?.error ?? "Could not save upload."
                }`,
              });
              return;
            }

            uploaded += 1;
            updateEntry(item.target.id, {
              status: "done",
              progress: 100,
              loadedBytes: item.target.file.size,
              error: undefined,
            });
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Could not save upload.";

          for (const item of group) {
            updateEntry(item.target.id, {
              status: "error",
              progress: 0,
              loadedBytes: 0,
              error: `${pendingLabel(item.target)}: ${message}`,
            });
          }
        }
      }
    }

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

        <PendingFileList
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
