import { HardDriveIcon } from "lucide-react";
import { cn } from "cn";

import { BRAND_TAGLINE } from "@/lib/brand";

export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <HardDriveIcon />
      </div>
      <div className="grid min-w-0 text-left leading-tight">
        <span className="truncate font-medium">Terasandi</span>
        <span className="truncate text-xs text-muted-foreground">
          {BRAND_TAGLINE}
        </span>
      </div>
    </div>
  );
}
