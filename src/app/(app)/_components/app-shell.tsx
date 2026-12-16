"use client";

import type { ReactNode } from "react";

import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppBreadcrumb } from "./app-breadcrumb";
import { AppSidebar } from "./app-sidebar";
import { UserMenu } from "./user-menu";

export function AppShell({
  children,
  storageUsage,
}: {
  children: ReactNode;
  storageUsage: ReactNode;
}) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar storageUsage={storageUsage} />
        <SidebarInset className="">
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="self-center" />
            <AppBreadcrumb />
            <div className="ml-auto flex items-center gap-1">
              <UserMenu />
            </div>
          </header>
          <div className="mx-auto flex w-full flex-1 flex-col gap-6 p-4 md:px-14 md:py-6">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
