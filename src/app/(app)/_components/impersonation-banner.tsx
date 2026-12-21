"use client";

import { Undo2Icon, UserRoundPenIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { useSession } from "@/lib/auth/session-client";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

const TOAST_ID = "impersonation";

export function ImpersonationBanner() {
  const router = useRouter();
  const { data: session } = useSession();
  const [pending, setPending] = useState(false);
  const impersonatedBy = (
    session?.session as { impersonatedBy?: string | null } | undefined
  )?.impersonatedBy;

  if (!impersonatedBy) {
    return null;
  }

  const targetName = session?.user?.name ?? "this user";

  async function handleStop() {
    setPending(true);
    const { error } = await authClient.admin.stopImpersonating();
    setPending(false);

    if (error) {
      notifyError(error.message ?? "Failed to stop impersonating", TOAST_ID);
      return;
    }

    notifySuccess("Returned to your account.", TOAST_ID);
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 border-b border-chart-3/40 bg-chart-3/10 px-4 py-2 text-sm"
    >
      <UserRoundPenIcon className="size-4 shrink-0 text-chart-3" />
      <span className="font-medium">Impersonating {targetName}</span>
      <span className="text-muted-foreground">
        You are viewing the app as this user.
      </span>
      <Button
        variant="outline"
        size="xs"
        className="ml-auto"
        disabled={pending}
        onClick={() => void handleStop()}
      >
        <Undo2Icon />
        {pending ? "Stopping..." : "Stop impersonating"}
      </Button>
    </div>
  );
}
