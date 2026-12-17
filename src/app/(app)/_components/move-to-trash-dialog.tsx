"use client";

import type { FileRecord } from "@/lib/files/record";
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

type MoveToTrashDialogProps = {
  targets: FileRecord[] | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function MoveToTrashDialog({
  targets,
  pending,
  onOpenChange,
  onConfirm,
}: MoveToTrashDialogProps) {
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
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={onConfirm}
          >
            {pending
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
