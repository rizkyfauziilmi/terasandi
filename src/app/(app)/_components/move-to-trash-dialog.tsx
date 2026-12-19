"use client";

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

export type MoveToTrashTarget = {
  id: string;
  name: string;
  kind: "file" | "folder";
};

type MoveToTrashDialogProps = {
  targets: MoveToTrashTarget[] | null;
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
  const single = count === 1 ? targets?.[0] : null;
  const title =
    count === 1
      ? single?.kind === "folder"
        ? "Move folder to trash?"
        : "Move file to trash?"
      : `Move ${count} items to trash?`;
  const description =
    count === 1
      ? single?.kind === "folder"
        ? `“${single.name}” and everything inside it will be moved to the trash. You can restore it later.`
        : `“${single?.name}” will be moved to the trash. You can restore it later.`
      : `The ${count} selected items will be moved to the trash. You can restore them later.`;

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
                : `Move ${count} items to trash`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
