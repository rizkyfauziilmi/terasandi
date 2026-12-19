"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  search: "Search",
  users: "Users",
  settings: "Settings",
};

function formatSegment(segments: string[], index: number) {
  const segment = segments[index];
  const label = ROUTE_LABELS[segment];

  if (label) return label;

  if (index > 0 && segments[index - 1] === "users") {
    return "User";
  }

  return decodeURIComponent(segment)
    .replace(/-/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function AppBreadcrumb() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  const isFilePreview =
    segments.length === 3 &&
    segments[0] === "files" &&
    segments[2] === "preview";

  const crumbs = isFilePreview
    ? [
        { href: "/", label: "My drive", isLast: false },
        { href: pathname, label: "Preview", isLast: true },
      ]
    : [
        { href: "/", label: "My drive", isLast: segments.length === 0 },
        ...segments.map((segment, index) => ({
          href: `/${segments.slice(0, index + 1).join("/")}`,
          label: formatSegment(segments, index),
          isLast: index === segments.length - 1,
        })),
      ];

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map((crumb, index) => (
          <Fragment key={crumb.href}>
            {index > 0 ? <BreadcrumbSeparator /> : null}
            <BreadcrumbItem className="min-w-0">
              {crumb.isLast ? (
                <BreadcrumbPage className="truncate">
                  {crumb.label}
                </BreadcrumbPage>
              ) : (
                <BreadcrumbLink
                  className="truncate"
                  render={<Link href={crumb.href} />}
                >
                  {crumb.label}
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
