"use client";

import { useDroppable } from "@dnd-kit/core";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import type { DragEventHandler, ReactNode } from "react";
import { cn } from "cn";

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FolderCrumb } from "@/lib/files/folder";
import { folderDroppableId } from "./folder-drop";

const COLLAPSE_THRESHOLD = 3;

export type BreadcrumbDropProps = {
  className?: string;
  onDragEnter?: DragEventHandler<HTMLElement>;
  onDragOver?: DragEventHandler<HTMLElement>;
  onDragLeave?: DragEventHandler<HTMLElement>;
  onDrop?: DragEventHandler<HTMLElement>;
};

function DroppableCrumbLink({
  folderId,
  href,
  title,
  dropProps,
  children,
}: {
  folderId: string | null;
  href: string;
  title?: string;
  dropProps?: BreadcrumbDropProps;
  children: ReactNode;
}) {
  const { setNodeRef } = useDroppable({
    id: folderDroppableId(folderId),
    data: { folderId },
  });
  const { className: dropClassName, ...dropHandlers } = dropProps ?? {};

  return (
    <BreadcrumbLink
      ref={setNodeRef}
      {...dropHandlers}
      className={cn("truncate", dropClassName)}
      title={title}
      render={<Link href={href} />}
    >
      {children}
    </BreadcrumbLink>
  );
}

function Crumb({
  crumb,
  isLast,
  getDropProps,
}: {
  crumb: FolderCrumb;
  isLast: boolean;
  getDropProps?: (folderId: string | null) => BreadcrumbDropProps | undefined;
}) {
  return (
    <>
      <BreadcrumbSeparator className="shrink-0">
        <ChevronRightIcon />
      </BreadcrumbSeparator>
      <BreadcrumbItem className="min-w-0">
        {isLast ? (
          <BreadcrumbPage className="truncate" title={crumb.name}>
            {crumb.name}
          </BreadcrumbPage>
        ) : (
          <DroppableCrumbLink
            folderId={crumb.id}
            href={`/?folder=${crumb.id}`}
            title={crumb.name}
            dropProps={getDropProps?.(crumb.id)}
          >
            {crumb.name}
          </DroppableCrumbLink>
        )}
      </BreadcrumbItem>
    </>
  );
}

export function FolderBreadcrumb({
  crumbs,
  getDropProps,
}: {
  crumbs: FolderCrumb[];
  getDropProps?: (folderId: string | null) => BreadcrumbDropProps | undefined;
}) {
  if (crumbs.length === 0) {
    return null;
  }

  const shouldCollapse = crumbs.length > COLLAPSE_THRESHOLD;
  const head = shouldCollapse ? crumbs.slice(0, 1) : crumbs;
  const hidden = shouldCollapse ? crumbs.slice(1, -2) : [];
  const tail = shouldCollapse ? crumbs.slice(-2) : [];

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="min-w-0 flex-nowrap overflow-hidden">
        <BreadcrumbItem className="shrink-0">
          <DroppableCrumbLink
            folderId={null}
            href="/"
            dropProps={getDropProps?.(null)}
          >
            My drive
          </DroppableCrumbLink>
        </BreadcrumbItem>
        {head.map((crumb, index) => (
          <Crumb
            key={crumb.id}
            crumb={crumb}
            isLast={!shouldCollapse && index === head.length - 1}
            getDropProps={getDropProps}
          />
        ))}
        {shouldCollapse ? (
          <>
            <BreadcrumbSeparator className="shrink-0">
              <ChevronRightIcon />
            </BreadcrumbSeparator>
            <BreadcrumbItem className="shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Show hidden folders"
                    />
                  }
                >
                  <BreadcrumbEllipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-w-64">
                  {hidden.map((crumb) => (
                    <DropdownMenuItem
                      key={crumb.id}
                      render={<Link href={`/?folder=${crumb.id}`} />}
                    >
                      <span className="truncate" title={crumb.name}>
                        {crumb.name}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
          </>
        ) : null}
        {tail.map((crumb, index) => (
          <Crumb
            key={crumb.id}
            crumb={crumb}
            isLast={index === tail.length - 1}
            getDropProps={getDropProps}
          />
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
