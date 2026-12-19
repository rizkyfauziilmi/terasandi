"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FolderPlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { createFolder } from "@/app/(app)/actions";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { FolderRecord } from "@/lib/files/folder";
import { FILE_TOAST_ID } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import { collectExcludedFolderIds, type DriveItemTarget } from "./drive-item";
import { moveItemSchema, type MoveItemValues } from "./move-item-schema";
import { NewFolderDialog } from "./new-folder-dialog";

type FolderOption = {
  id: string;
  name: string;
  depth: number;
};

type MoveItemDialogProps = {
  targets: DriveItemTarget[];
  folders: FolderRecord[];
  currentFolderId: string | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (targetFolderId: string | null) => void;
};

function buildFolderOptions(
  folders: FolderRecord[],
  excludedIds: Set<string>,
  currentFolderId: string | null,
): FolderOption[] {
  const childrenByParent = new Map<string | null, FolderRecord[]>();

  for (const folder of folders) {
    const list = childrenByParent.get(folder.parentId) ?? [];
    list.push(folder);
    childrenByParent.set(folder.parentId, list);
  }

  const options: FolderOption[] = [];

  function visit(parentId: string | null, depth: number) {
    for (const folder of childrenByParent.get(parentId) ?? []) {
      if (excludedIds.has(folder.id)) continue;
      // The current folder is where these items already live, so it is not a
      // destination; keep walking so its subfolders stay available.
      if (folder.id !== currentFolderId) {
        options.push({ id: folder.id, name: folder.name, depth });
      }
      visit(folder.id, depth + 1);
    }
  }

  visit(null, 0);
  return options;
}

function targetSummary(targets: DriveItemTarget[]) {
  if (targets.length === 1) {
    return `“${targets[0].name}”`;
  }

  return `${targets.length} selected items`;
}

export function MoveItemDialog({
  targets,
  folders,
  currentFolderId,
  pending,
  onOpenChange,
  onConfirm,
}: MoveItemDialogProps) {
  const [createdFolders, setCreatedFolders] = useState<FolderRecord[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const availableFolders = useMemo(() => {
    const knownIds = new Set(folders.map((folder) => folder.id));

    return [
      ...folders,
      ...createdFolders.filter((folder) => !knownIds.has(folder.id)),
    ];
  }, [folders, createdFolders]);
  const excludedIds = useMemo(
    () =>
      collectExcludedFolderIds(
        availableFolders,
        targets
          .filter((target) => target.kind === "folder")
          .map((target) => target.id),
      ),
    [availableFolders, targets],
  );
  const options = buildFolderOptions(
    availableFolders,
    excludedIds,
    currentFolderId,
  );
  const rootSelectable = currentFolderId !== null;
  const hasDestinations = rootSelectable || options.length > 0;
  const defaultTarget = rootSelectable ? "root" : (options[0]?.id ?? "");
  const form = useForm<MoveItemValues>({
    resolver: zodResolver(moveItemSchema),
    mode: "onChange",
    defaultValues: { targetFolderId: defaultTarget },
  });
  const selectedTarget = useWatch({
    control: form.control,
    name: "targetFolderId",
  });
  const labelById = new Map(options.map((option) => [option.id, option.name]));
  const newFolderParentId =
    selectedTarget === ""
      ? currentFolderId
      : selectedTarget === "root"
        ? null
        : selectedTarget;
  const newFolderParentName = newFolderParentId
    ? (availableFolders.find((folder) => folder.id === newFolderParentId)
        ?.name ?? null)
    : null;

  async function confirmCreateFolder(name: string) {
    if (isCreatingFolder) return;

    setIsCreatingFolder(true);

    try {
      const result = await createFolder(newFolderParentId, name).catch(() => ({
        error: "Could not create folder.",
        folder: undefined,
      }));

      if (result.error || !result.folder) {
        throw new Error(result.error ?? "Could not create folder.");
      }

      const folder = result.folder;

      setCreatedFolders((current) => [...current, folder]);
      form.setValue("targetFolderId", folder.id, {
        shouldValidate: true,
        shouldDirty: true,
      });
      setNewFolderOpen(false);
      notifySuccess("Folder created.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not create folder.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsCreatingFolder(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) =>
            onConfirm(
              values.targetFolderId === "root" ? null : values.targetFolderId,
            ),
          )}
        >
          <DialogHeader>
            <DialogTitle>Move to folder</DialogTitle>
            <DialogDescription>
              {hasDestinations
                ? `Choose where to move ${targetSummary(targets)}.`
                : "There are no other folders to move this item to."}
            </DialogDescription>
          </DialogHeader>
          <Controller
            name="targetFolderId"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="move-target">Destination</FieldLabel>
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    if (value) field.onChange(value);
                  }}
                  disabled={pending || !hasDestinations}
                >
                  <SelectTrigger
                    id="move-target"
                    className="w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue>
                      {(value: string) =>
                        value === "root"
                          ? "My drive"
                          : (labelById.get(value) ?? "Select folder")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start">
                    <SelectGroup>
                      {rootSelectable ? (
                        <SelectItem value="root">My drive</SelectItem>
                      ) : null}
                      {options.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {`${"— ".repeat(option.depth)}${option.name}`}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            disabled={pending || isCreatingFolder}
            onClick={() => setNewFolderOpen(true)}
          >
            <FolderPlusIcon />
            New folder
          </Button>
          <DialogFooter>
            <DialogClose
              render={
                <Button variant="outline" type="button" disabled={pending} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={pending || !hasDestinations}>
              {pending ? "Moving…" : "Move"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {newFolderOpen ? (
        <NewFolderDialog
          parentName={newFolderParentName}
          isCreating={isCreatingFolder}
          onOpenChange={(open) => {
            if (!open && !isCreatingFolder) setNewFolderOpen(false);
          }}
          onConfirm={(name) => void confirmCreateFolder(name)}
        />
      ) : null}
    </Dialog>
  );
}
