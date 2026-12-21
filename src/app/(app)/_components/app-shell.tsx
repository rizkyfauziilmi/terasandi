"use client";

import type { ReactNode } from "react";

import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SessionProvider, type AppSession } from "@/lib/auth/session-client";
import { AppBreadcrumb } from "./app-breadcrumb";
import { AppSidebar } from "./app-sidebar";
import { ImpersonationBanner } from "./impersonation-banner";
import { UserMenu } from "./user-menu";

export function AppShell({
  initialSession,
  children,
  storageUsage,
}: {
  initialSession: AppSession | null;
  children: ReactNode;
  storageUsage: ReactNode;
}) {
  return (
    <SessionProvider initialSession={initialSession}>
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar storageUsage={storageUsage} />
          <SidebarInset>
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
              <SidebarTrigger className="-ml-1" />
              <Separator orientation="vertical" className="self-center" />
              <div className="flex-1">
                <AppBreadcrumb />
              </div>
              <Separator orientation="vertical" className="self-center" />
              <div className="ml-auto flex items-center gap-1">
                <UserMenu />
              </div>
            </header>
            <ImpersonationBanner />
            <div className="mx-auto flex w-full min-w-0 flex-1 flex-col gap-6 p-4 md:py-6 md:pr-[3.55rem] md:pl-[3.05rem]">
              {children}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </SessionProvider>
  );
}
