"use client";

import {
  ClockIcon,
  FolderIcon,
  LayoutDashboardIcon,
  SearchIcon,
  Share2Icon,
  StarIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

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
  useSidebar,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth/client";
import { parseUser } from "@/lib/user/profile";
import { version } from "../../../../package.json";
import { SearchInput } from "./search-input";

type NavItem = {
  href: string;
  icon: LucideIcon;
  title: string;
};

const DASHBOARD_ITEM: NavItem = {
  title: "Dashboard",
  icon: LayoutDashboardIcon,
  href: "/dashboard",
};

const NAV_ITEMS: NavItem[] = [
  { title: "My drive", icon: FolderIcon, href: "/" },
  { title: "Search", icon: SearchIcon, href: "/search" },
  { title: "Recent", icon: ClockIcon, href: "/recent" },
  { title: "Shared", icon: Share2Icon, href: "/shared" },
  { title: "Starred", icon: StarIcon, href: "/starred" },
  { title: "Trash", icon: Trash2Icon, href: "/trash" },
];

function SidebarNavMenu({ pathname }: { pathname: string }) {
  const { setOpenMobile } = useSidebar();
  const { data: session } = authClient.useSession();
  const isAdmin = parseUser(session?.user).isAdmin;
  const items = isAdmin ? [DASHBOARD_ITEM, ...NAV_ITEMS] : NAV_ITEMS;

  return (
    <SidebarContent data-tour="workspace-nav">
      <SidebarGroup>
        <SidebarGroupLabel>Workspace</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {items.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  tooltip={item.title}
                  isActive={item.href === pathname}
                  data-tour={
                    item.href === DASHBOARD_ITEM.href ? "dashboard" : undefined
                  }
                  render={<Link href={item.href} />}
                  onClick={() => setOpenMobile(false)}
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

export function AppSidebar({ storageUsage }: { storageUsage: ReactNode }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Terasandi"
              render={<Link href="/" />}
              onClick={() => setOpenMobile(false)}
            >
              <Brand />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <div
        className="px-2 pb-2 group-data-[collapsible=icon]:hidden"
        data-tour="search"
      >
        <Suspense
          fallback={
            <div className="h-8 rounded-lg border border-input bg-background" />
          }
        >
          <SearchInput
            placeholder="Search drive"
            onSubmit={() => setOpenMobile(false)}
          />
        </Suspense>
      </div>

      <SidebarNavMenu pathname={pathname} />
      <SidebarFooter
        className="group-data-[collapsible=icon]:hidden"
        data-tour="storage"
      >
        {storageUsage}
        <p className="px-2 text-xs text-muted-foreground">
          Terasandi v{version}
        </p>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
