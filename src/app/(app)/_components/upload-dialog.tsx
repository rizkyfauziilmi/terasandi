"use client";

import { Loader2Icon, PlusIcon, UploadIcon, XIcon } from "lucide-react";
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
import { Progress } from "@/components/ui/progress";
import {
  cancelUploads,
  completeUploads,
  createUploads,
} from "@/app/(app)/actions";
import { formatBytes } from "@/lib/files/record";
import { postToStorage } from "@/lib/files/upload-client";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import { useFileDrop } from "./use-file-drop";
import { Input } from "@/components/ui/input";

type UploadStatus = "idle" | "uploading" | "done" | "error" | "rejected";

type PendingFile = {
  id: string;
  file: File;
  status: UploadStatus;
  progress: number;
  error?: string;
};

// React key only. crypto.randomUUID is unavailable over plain HTTP on a LAN IP,
// so a session counter is enough.
let pendingId = 0;
const nextId = () => `pending-${++pendingId}`;

type UploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maxFileSizeBytes: number;
  uploadConcurrency: number;
  initialFiles?: File[];
};

function toPendingFiles(
  files: File[],
  maxFileSizeBytes: number,
): PendingFile[] {
  return files.map((file) =>
    file.size < 1
      ? {
          id: nextId(),
          file,
          status: "rejected" as const,
          progress: 0,
          error: "File is empty.",
        }
      : file.size > maxFileSizeBytes
        ? {
            id: nextId(),
            file,
            status: "rejected" as const,
            progress: 0,
            error: `File is larger than ${formatBytes(maxFileSizeBytes)}.`,
          }
        : {
            id: nextId(),
            file,
            status: "idle" as const,
            progress: 0,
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
};

const UPLOAD_TOAST_ID = "upload-dialog";

function isUploadable(item: PendingFile) {
  return item.status === "idle" || item.status === "error";
}

function EmptySelection() {
  return (
    <Empty className="border py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UploadIcon />
        </EmptyMedia>
        <EmptyTitle>No files selected</EmptyTitle>
        <EmptyDescription>
          Drag files here or add them from your device to upload them to My
          drive.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type PendingFileRowProps = {
  item: PendingFile;
  onRemove: (id: string) => void;
};

function PendingFileRow({ item, onRemove }: PendingFileRowProps) {
  return (
    <Attachment
      state={item.status === "rejected" ? "error" : item.status}
      size="sm"
      className="w-full"
    >
      <AttachmentMedia>
        <FileTypeIcon mimeType={item.file.type} />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{item.file.name}</AttachmentTitle>
        <AttachmentDescription>
          {item.status === "error" || item.status === "rejected"
            ? item.error
            : item.status === "done"
              ? "Uploaded"
              : item.status === "uploading"
                ? `${item.progress}% of ${formatBytes(item.file.size)}`
                : formatBytes(item.file.size)}
        </AttachmentDescription>
        {item.status === "uploading" ? (
          <Progress
            value={item.progress}
            className="mt-1.5 gap-0"
            aria-label={`Upload progress for ${item.file.name}`}
          />
        ) : null}
      </AttachmentContent>
      <AttachmentActions>
        <AttachmentAction
          aria-label={`Remove ${item.file.name}`}
          disabled={item.status === "uploading"}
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
  onRemove: (id: string) => void;
};

function PendingFileList({ pending, onRemove }: PendingFileListProps) {
  if (pending.length === 0) {
    return <EmptySelection />;
  }

  return (
    <AttachmentGroup className="max-h-64 flex-wrap overflow-x-hidden overflow-y-auto">
      {pending.map((item) => (
        <PendingFileRow key={item.id} item={item} onRemove={onRemove} />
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
  initialFiles,
}: UploadDialogProps) {
  const [pending, setPending] = useState<PendingFile[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const seededRef = useRef<File[] | null>(null);

  const isUploading = pending.some((item) => item.status === "uploading");
  const uploadableCount = pending.filter(isUploadable).length;
  const canUpload = uploadableCount > 0 && !isUploading;

  // The zone stays active while uploading so a dropped file cannot navigate the
  // browser away mid-upload; the drop is then ignored and the overlay hidden.
  const drop = useFileDrop((files) => {
    if (isUploading) return;
    setPending((current) => [
      ...current,
      ...toPendingFiles(files, maxFileSizeBytes),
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

  function addFiles(list: FileList | null) {
    if (!list?.length) return;

    setPending((current) => [
      ...current,
      ...toPendingFiles(Array.from(list), maxFileSizeBytes),
    ]);
  }

  function removeFile(id: string) {
    setPending((current) => current.filter((item) => item.id !== id));
  }

  async function uploadAll() {
    const targets = pending.filter(isUploadable);
    if (!targets.length) return;

    const targetIds = new Set(targets.map((target) => target.id));

    setPending((current) =>
      current.map((entry) =>
        targetIds.has(entry.id)
          ? { ...entry, status: "uploading", progress: 0, error: undefined }
          : entry,
      ),
    );

    function updateEntry(
      id: string,
      patch: Partial<Pick<PendingFile, "status" | "progress" | "error">>,
    ) {
      setPending((current) =>
        current.map((entry) =>
          entry.id === id ? { ...entry, ...patch } : entry,
        ),
      );
    }

    let uploaded = 0;
    let created: Awaited<ReturnType<typeof createUploads>>;

    try {
      created = await createUploads(
        targets.map((target) => ({
          name: target.file.name,
          size: target.file.size,
        })),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not start upload.";

      for (const target of targets) {
        updateEntry(target.id, {
          status: "error",
          progress: 0,
          error: `${target.file.name}: ${message}`,
        });
      }

      notifyError("No files were uploaded.", UPLOAD_TOAST_ID);
      return;
    }

    const accepted: AcceptedUpload[] = [];

    targets.forEach((target, index) => {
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
          error: `${target.file.name}: ${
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
      });
    });

    const posted = await pMap(
      accepted,
      async (item) => {
        const postError = await postToStorage(
          item.url,
          item.fields,
          item.target.file,
          (progress) => updateEntry(item.target.id, { progress }),
        ).catch(() => `Could not upload ${item.target.file.name}.`);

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
      try {
        const completed = await completeUploads(
          toComplete.map((item) => ({ id: item.id, name: item.name })),
        );

        toComplete.forEach((item, index) => {
          const result = completed.results?.[index];

          if (!result || result.error) {
            updateEntry(item.target.id, {
              status: "error",
              progress: 0,
              error: `${item.target.file.name}: ${
                result?.error ?? "Could not save upload."
              }`,
            });
            return;
          }

          uploaded += 1;
          updateEntry(item.target.id, {
            status: "done",
            progress: 100,
            error: undefined,
          });
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Could not save upload.";

        for (const item of toComplete) {
          updateEntry(item.target.id, {
            status: "error",
            progress: 0,
            error: `${item.target.file.name}: ${message}`,
          });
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
      setPending([]);
      onOpenChange(false);
    } else {
      notifyError(
        uploaded === 0
          ? "No files were uploaded."
          : `${uploaded} of ${targets.length} files uploaded.`,
        UPLOAD_TOAST_ID,
      );
    }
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
            Drag files here or add them from your device, then start the upload.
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

        <PendingFileList pending={pending} onRemove={removeFile} />

        <Button
          variant="outline"
          size="sm"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          <PlusIcon data-icon="inline-start" />
          Add files
        </Button>

        <UploadActions
          isUploading={isUploading}
          canUpload={canUpload}
          fileCount={uploadableCount}
          onUpload={uploadAll}
        />

        {drop.isDragging && !isUploading ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-primary bg-popover/95 text-sm font-medium">
            <UploadIcon className="size-5 text-muted-foreground" />
            Drop files here
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
