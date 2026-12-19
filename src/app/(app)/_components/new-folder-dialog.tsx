"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import { folderNameSchema, type FolderNameValues } from "@/lib/files/folder";

type NewFolderDialogProps = {
  parentName: string | null;
  isCreating: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => void;
};

export function NewFolderDialog({
  parentName,
  isCreating,
  onOpenChange,
  onConfirm,
}: NewFolderDialogProps) {
  const form = useForm<FolderNameValues>({
    resolver: zodResolver(folderNameSchema),
    mode: "onChange",
    defaultValues: { name: "" },
  });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !isCreating) onOpenChange(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((values) => onConfirm(values.name))}
        >
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>
              {parentName
                ? `Create a folder inside “${parentName}”.`
                : "Create a folder in My drive."}
            </DialogDescription>
          </DialogHeader>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="new-folder-name">Folder name</FieldLabel>
                <Input
                  {...field}
                  id="new-folder-name"
                  autoFocus
                  disabled={isCreating}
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
                <Button variant="outline" type="button" disabled={isCreating} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isCreating}>
              {isCreating ? "Creating…" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
