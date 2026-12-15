"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOutIcon, SettingsIcon, SunMoonIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { authClient } from "@/lib/auth/client";
import { notifyError } from "@/lib/ui/notify";
import { parseUser } from "@/lib/user/profile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type AccountSummaryProps = {
  name: string;
  displayUsername: string | null;
  email: string;
  isAdmin: boolean;
};

function AccountSummary({
  name,
  displayUsername,
  email,
  isAdmin,
}: AccountSummaryProps) {
  return (
    <>
      <span className="flex items-center gap-2 text-sm text-foreground">
        <span className="truncate">{displayUsername ?? name}</span>
        {isAdmin ? <Badge variant="default">Admin</Badge> : null}
      </span>
      {email ? (
        <span className="block truncate font-normal">{email}</span>
      ) : null}
    </>
  );
}

export function UserMenu() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { resolvedTheme, setTheme } = useTheme();

  const {
    name,
    displayUsername,
    email,
    image,
    initials,
    isAdmin: isAdminUser,
  } = parseUser(session?.user);
  const isDark = resolvedTheme === "dark";

  async function handleLogout() {
    const { error } = await authClient.signOut();

    if (error) {
      notifyError(error.message ?? "Failed to sign out");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label="Open user menu"
          />
        }
      >
        <Avatar>
          {image ? <AvatarImage src={image} alt={name} /> : null}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <AccountSummary
              name={name}
              displayUsername={displayUsername}
              email={email}
              isAdmin={isAdminUser}
            />
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/settings" />}>
            <SettingsIcon />
            Settings
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem
            checked={isDark}
            onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
          >
            <SunMoonIcon />
            Dark mode
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handleLogout}>
          <LogOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
