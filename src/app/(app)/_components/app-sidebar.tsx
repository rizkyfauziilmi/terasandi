"use client";

import {
  ClockIcon,
  FolderIcon,
  Share2Icon,
  StarIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Brand } from "@/components/brand";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { Progress } from "@/components/ui/progress";
import { notifyInfo } from "@/lib/ui/notify";
import { version } from "../../../../package.json";

const STORAGE_TOTAL_GB = 10;
const STORAGE_USED_GB = 2.4;
const STORAGE_PERCENT = Math.round((STORAGE_USED_GB / STORAGE_TOTAL_GB) * 100);

type NavItem = {
  href?: string;
  icon: LucideIcon;
  title: string;
};

const NAV_ITEMS: NavItem[] = [
  { title: "My drive", icon: FolderIcon, href: "/" },
  { title: "Recent", icon: ClockIcon },
  { title: "Shared", icon: Share2Icon, href: "/shared" },
  { title: "Starred", icon: StarIcon, href: "/starred" },
  { title: "Trash", icon: Trash2Icon, href: "/trash" },
];

function SidebarNavMenu({ pathname }: { pathname: string }) {
  return (
    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupLabel>Workspace</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {NAV_ITEMS.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  tooltip={item.title}
                  isActive={item.href === pathname}
                  render={item.href ? <Link href={item.href} /> : undefined}
                  onClick={
                    item.href
                      ? undefined
                      : () =>
                          notifyInfo(
                            `${item.title} is not connected yet.`,
                            "drive-nav",
                          )
                  }
                >
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
  );
}

function StorageUsage() {
  return (
    <SidebarFooter className="group-data-[collapsible=icon]:hidden">
      <SidebarGroup className="p-0">
        <SidebarGroupLabel>Storage</SidebarGroupLabel>
        <SidebarGroupContent className="flex flex-col gap-2 px-2">
          <Progress
            value={STORAGE_PERCENT}
            aria-label="Storage used"
            getAriaValueText={() => `${STORAGE_PERCENT}% used`}
          />
          <p className="text-xs text-muted-foreground">
            {STORAGE_USED_GB} GB of {STORAGE_TOTAL_GB} GB used
          </p>
        </SidebarGroupContent>
      </SidebarGroup>
      <p className="px-2 text-xs text-muted-foreground">Terasandi v{version}</p>
    </SidebarFooter>
  );
}

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Terasandi"
              render={<Link href="/" />}
            >
              <Brand />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarNavMenu pathname={pathname} />
      <StorageUsage />

      <SidebarRail />
    </Sidebar>
  );
}
