"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  DownloadIcon,
  EyeIcon,
  FolderPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SearchIcon,
  Share2Icon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { FileTypeIcon } from "@/components/file-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createDownloadUrl,
  renameFile,
  setStarred,
  trashFile,
} from "@/app/(app)/actions";
import {
  FILE_DATE_FORMAT,
  FILE_TOAST_ID,
  formatBytes,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifyInfo, notifySuccess } from "@/lib/ui/notify";

import { UploadDialog } from "./upload-dialog";
import { useFileDrop } from "./use-file-drop";
import { ShareDialog } from "./share-dialog";
import { renameFileSchema, type RenameFileValues } from "./rename-file-schema";

function notifyNotConnected(action: string) {
  notifyInfo(`${action} is not connected yet.`, FILE_TOAST_ID);
}

function DriveHeader({ onUpload }: { onUpload: () => void }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          My drive
        </h1>
        <p className="text-sm text-muted-foreground">
          Drag files anywhere on this page to upload, or use Upload.
        </p>
      </div>
      <Button onClick={onUpload} aria-label="Upload files">
        <UploadIcon data-icon="inline-start" />
        Upload
      </Button>
    </header>
  );
}

type FilesToolbarProps = {
  query: string;
  fileCount: number;
  selectedCount: number;
  onQueryChange: (value: string) => void;
  onDeleteSelected: () => void;
};

function FilesToolbar({
  query,
  fileCount,
  selectedCount,
  onQueryChange,
  onDeleteSelected,
}: FilesToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4">
      <InputGroup className="max-w-xs">
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search files"
          aria-label="Search files"
        />
      </InputGroup>
      <div className="flex items-center gap-3">
        {selectedCount > 0 ? (
          <Button variant="destructive" size="sm" onClick={onDeleteSelected}>
            <Trash2Icon />
            Move to trash
          </Button>
        ) : null}
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {selectedCount > 0
            ? `${selectedCount} selected`
            : `${fileCount} ${fileCount === 1 ? "item" : "items"}`}
        </p>
      </div>
    </div>
  );
}

type FileRowProps = {
  file: FileRecord;
  isSelected: boolean;
  onToggle: (id: string, checked: boolean) => void;
  onRename: (file: FileRecord) => void;
  onShare: (file: FileRecord) => void;
  onStar: (file: FileRecord, starred: boolean) => void;
  onDelete: (file: FileRecord) => void;
};

function FileRow({
  file,
  isSelected,
  onToggle,
  onRename,
  onShare,
  onStar,
  onDelete,
}: FileRowProps) {
  return (
    <TableRow className="h-9" data-state={isSelected ? "selected" : undefined}>
      <TableCell className="w-8 pl-4">
        <Checkbox
          aria-label={`Select ${file.name}`}
          checked={isSelected}
          onCheckedChange={(checked) => onToggle(file.id, checked === true)}
        />
      </TableCell>
      <TableCell className="max-w-0 py-2">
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
      </TableCell>
      <TableCell className="hidden text-muted-foreground sm:table-cell">
        {FILE_DATE_FORMAT.format(new Date(file.updatedAt))}
      </TableCell>
      <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
        {formatBytes(file.size)}
      </TableCell>
      <TableCell className="w-10 pr-4">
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
            <DropdownMenuItem
              render={<Link href={`/files/${file.id}/preview`} />}
            >
              <EyeIcon />
              Preview
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                const result = await createDownloadUrl(file.id).catch(
                  () => null,
                );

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
              <StarIcon
                className={file.starredAt ? "fill-current" : undefined}
              />
              {file.starredAt ? "Remove from starred" : "Add to starred"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onDelete(file)}
            >
              <Trash2Icon />
              Move to trash
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

type FileTableProps = {
  files: FileRecord[];
  selected: string[];
  onToggleAll: (checked: boolean) => void;
  onToggle: (id: string, checked: boolean) => void;
  onRename: (file: FileRecord) => void;
  onShare: (file: FileRecord) => void;
  onStar: (file: FileRecord, starred: boolean) => void;
  onDelete: (file: FileRecord) => void;
};

function FileTable({
  files,
  selected,
  onToggleAll,
  onToggle,
  onRename,
  onShare,
  onStar,
  onDelete,
}: FileTableProps) {
  const allSelected = files.length > 0 && selected.length === files.length;
  const someSelected =
    !allSelected && files.some((file) => selected.includes(file.id));

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-8 pl-4">
            <Checkbox
              aria-label="Select all files"
              checked={allSelected}
              indeterminate={someSelected}
              onCheckedChange={(checked) => onToggleAll(checked === true)}
            />
          </TableHead>
          <TableHead>Name</TableHead>
          <TableHead className="hidden sm:table-cell">Modified</TableHead>
          <TableHead className="hidden md:table-cell">Size</TableHead>
          <TableHead className="w-10 pr-4">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            isSelected={selected.includes(file.id)}
            onToggle={onToggle}
            onRename={onRename}
            onShare={onShare}
            onStar={onStar}
            onDelete={onDelete}
          />
        ))}
      </TableBody>
    </Table>
  );
}

export function DriveBrowserSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <Skeleton className="h-9 w-48" />
      <Card>
        <CardContent className="flex flex-col gap-2 px-4 pt-1 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyFiles() {
  return (
    <Empty className="border px-4 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UploadIcon />
        </EmptyMedia>
        <EmptyTitle>No files yet</EmptyTitle>
        <EmptyDescription>
          Drag files here or use Upload to store your first file in My drive.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <Empty className="border-t px-4 py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchIcon />
        </EmptyMedia>
        <EmptyTitle>No files found</EmptyTitle>
        <EmptyDescription>
          No files match “{query}”. Try another name or clear the search.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" onClick={onClear}>
          Clear search
        </Button>
      </EmptyContent>
    </Empty>
  );
}

type DeleteFilesDialogProps = {
  targets: FileRecord[] | null;
  isDeleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

function DeleteFilesDialog({
  targets,
  isDeleting,
  onOpenChange,
  onConfirm,
}: DeleteFilesDialogProps) {
  const count = targets?.length ?? 0;
  const title =
    count === 1 ? "Move file to trash?" : `Move ${count} files to trash?`;
  const description =
    count === 1
      ? `“${targets?.[0].name}” will be moved to the trash. You can restore it later.`
      : `The ${count} selected files will be moved to the trash. You can restore them later.`;

  return (
    <AlertDialog open={targets !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isDeleting}
            onClick={onConfirm}
          >
            {isDeleting
              ? "Moving…"
              : count === 1
                ? "Move to trash"
                : `Move ${count} files to trash`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type RenameFileDialogProps = {
  file: FileRecord;
  isRenaming: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => void;
};

function RenameFileDialog({
  file,
  isRenaming,
  onOpenChange,
  onConfirm,
}: RenameFileDialogProps) {
  const form = useForm<RenameFileValues>({
    resolver: zodResolver(renameFileSchema),
    mode: "onChange",
    defaultValues: { name: file.name },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isRenaming) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => onConfirm(values.name))}
        >
          <DialogHeader>
            <DialogTitle>Rename file</DialogTitle>
            <DialogDescription>
              Enter a new name for “{file.name}”.
            </DialogDescription>
          </DialogHeader>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="rename-file" className="sr-only">
                  File name
                </FieldLabel>
                <Input
                  {...field}
                  id="rename-file"
                  autoFocus
                  disabled={isRenaming}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" type="button" disabled={isRenaming} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isRenaming}>
              {isRenaming ? "Renaming…" : "Rename"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DriveBrowser({
  files: allFiles,
  maxFileSizeMb,
}: {
  files: FileRecord[];
  maxFileSizeMb: number;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [renameTarget, setRenameTarget] = useState<FileRecord | null>(null);
  const [shareTarget, setShareTarget] = useState<FileRecord | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<FileRecord[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Dialog is portaled, but React events still bubble to this container, so
  // the page drop target stays off while the dialog handles its own drops.
  const drop = useFileDrop(
    (files) => {
      setDroppedFiles(files);
      setUploadOpen(true);
    },
    { enabled: !uploadOpen },
  );

  function handleUploadOpenChange(next: boolean) {
    setUploadOpen(next);
    if (!next) setDroppedFiles([]);
  }

  const files = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return allFiles;
    return allFiles.filter((file) => file.name.toLowerCase().includes(term));
  }, [allFiles, query]);

  const selectedFiles = useMemo(
    () => allFiles.filter((file) => selected.includes(file.id)),
    [allFiles, selected],
  );

  function toggleAll(checked: boolean) {
    setSelected(checked ? files.map((file) => file.id) : []);
  }

  function toggleFile(id: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((value) => value !== id),
    );
  }

  async function confirmRename(name: string) {
    if (!renameTarget || isRenaming) return;

    setIsRenaming(true);

    try {
      const result = await renameFile(renameTarget.id, name);

      if (result.error || !result.file) {
        throw new Error(result.error ?? "Could not rename file.");
      }

      setRenameTarget(null);
      notifySuccess("File renamed.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not rename file.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsRenaming(false);
    }
  }

  async function toggleStar(file: FileRecord, starred: boolean) {
    const result = await setStarred(file.id, starred).catch(() => ({
      error: "Could not update starred.",
    }));

    if (result.error) {
      notifyError(result.error, FILE_TOAST_ID);
      return;
    }

    notifySuccess(
      starred ? "Added to starred." : "Removed from starred.",
      FILE_TOAST_ID,
    );
  }

  async function confirmDelete() {
    if (!deleteTargets || isDeleting) return;

    setIsDeleting(true);

    const results = await Promise.all(
      deleteTargets.map((target) =>
        trashFile(target.id).catch(() => ({
          error: "Could not move file to trash.",
        })),
      ),
    );
    const trashed = deleteTargets.filter((_, index) => !results[index].error);
    const failed = deleteTargets.length - trashed.length;

    setIsDeleting(false);
    setDeleteTargets(null);
    setSelected((current) =>
      current.filter((id) => !trashed.some((entry) => entry.id === id)),
    );

    if (failed > 0) {
      notifyError(
        trashed.length === 0
          ? "No files were moved to trash."
          : `${trashed.length} of ${deleteTargets.length} files moved to trash.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      trashed.length === 1
        ? "1 file moved to trash."
        : `${trashed.length} files moved to trash.`,
      FILE_TOAST_ID,
    );
  }

  return (
    <div
      className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8"
      {...drop.handlers}
    >
      <DriveHeader onUpload={() => setUploadOpen(true)} />

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Files</CardTitle>
          <CardDescription>
            {allFiles.length} {allFiles.length === 1 ? "item" : "items"} in My
            drive
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => notifyNotConnected("New folder")}
            >
              <FolderPlusIcon />
              New folder
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-2">
          <FilesToolbar
            query={query}
            fileCount={files.length}
            selectedCount={selected.length}
            onQueryChange={setQuery}
            onDeleteSelected={() => setDeleteTargets(selectedFiles)}
          />

          {files.length > 0 ? (
            <FileTable
              files={files}
              selected={selected}
              onToggleAll={toggleAll}
              onToggle={toggleFile}
              onRename={setRenameTarget}
              onShare={setShareTarget}
              onStar={toggleStar}
              onDelete={(file) => setDeleteTargets([file])}
            />
          ) : allFiles.length === 0 ? (
            <EmptyFiles />
          ) : (
            <NoResults query={query} onClear={() => setQuery("")} />
          )}
        </CardContent>
      </Card>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={handleUploadOpenChange}
        maxFileSizeMb={maxFileSizeMb}
        initialFiles={droppedFiles}
      />

      {drop.isDragging ? (
        <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/85 text-center">
          <UploadIcon className="size-6 text-muted-foreground" />
          <p className="font-medium">Drop files to upload</p>
          <p className="text-sm text-muted-foreground">
            Review them in the upload dialog before uploading.
          </p>
        </div>
      ) : null}

      {renameTarget ? (
        <RenameFileDialog
          key={renameTarget.id}
          file={renameTarget}
          isRenaming={isRenaming}
          onOpenChange={(open) => {
            if (!open && !isRenaming) setRenameTarget(null);
          }}
          onConfirm={confirmRename}
        />
      ) : null}

      {shareTarget ? (
        <ShareDialog
          key={shareTarget.id}
          file={shareTarget}
          open
          onOpenChange={(open) => {
            if (!open) setShareTarget(null);
          }}
        />
      ) : null}

      <DeleteFilesDialog
        targets={deleteTargets}
        isDeleting={isDeleting}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteTargets(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
