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

import { folderNameSchema } from "@/lib/files/folder";
import { renameFileSchema } from "./rename-file-schema";

type RenameItemDialogProps = {
  kind: "file" | "folder";
  name: string;
  isRenaming: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => void;
};

type RenameValues = { name: string };

export function RenameItemDialog({
  kind,
  name,
  isRenaming,
  onOpenChange,
  onConfirm,
}: RenameItemDialogProps) {
  const form = useForm<RenameValues>({
    resolver: zodResolver(
      kind === "folder" ? folderNameSchema : renameFileSchema,
    ),
    mode: "onChange",
    defaultValues: { name },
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
            <DialogTitle>
              Rename {kind === "folder" ? "folder" : "file"}
            </DialogTitle>
            <DialogDescription>
              Enter a new name for “{name}”.
            </DialogDescription>
          </DialogHeader>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="rename-item" className="sr-only">
                  {kind === "folder" ? "Folder name" : "File name"}
                </FieldLabel>
                <Input
                  {...field}
                  id="rename-item"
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
