"use client";

import { TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
} from "@/components/ui/sidebar";
import { formatBytes } from "@/lib/files/record";

type StorageUsageProps = {
  usedBytes: number;
  quotaBytes: number;
  serverFull: boolean;
};

export function StorageUsage({
  usedBytes,
  quotaBytes,
  serverFull,
}: StorageUsageProps) {
  const overQuota = usedBytes > quotaBytes;
  const percent =
    quotaBytes > 0
      ? Math.min(
          100,
          overQuota ? 100 : Math.round((usedBytes / quotaBytes) * 100),
        )
      : usedBytes > 0
        ? 100
        : 0;

  return (
    <SidebarGroup className="p-0">
      <SidebarGroupLabel>Storage</SidebarGroupLabel>
      <SidebarGroupContent className="flex flex-col gap-2 px-2">
        <Progress
          value={percent}
          aria-label="Storage used"
          getAriaValueText={() => `${percent}% used`}
        />
        <p className="text-xs text-muted-foreground">
          {formatBytes(usedBytes)} of {formatBytes(quotaBytes)} used
        </p>
        {overQuota ? (
          <p className="flex items-start gap-1 text-xs text-destructive">
            <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" />
            Over quota. New uploads are blocked.
          </p>
        ) : null}
        {serverFull ? (
          <Alert variant="destructive" className="px-3 py-2 text-xs">
            <TriangleAlertIcon />
            <AlertTitle>Server storage full</AlertTitle>
            <AlertDescription className="text-xs">
              Uploads are blocked.
            </AlertDescription>
          </Alert>
        ) : null}
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function StorageUsageSkeleton() {
  return (
    <SidebarGroup className="p-0">
      <SidebarGroupLabel>Storage</SidebarGroupLabel>
      <SidebarGroupContent className="flex flex-col gap-2 px-2">
        <Skeleton className="h-1 w-full rounded-full" />
        <Skeleton className="h-4 w-28" />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
