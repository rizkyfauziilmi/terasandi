"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CompassIcon, LogOutIcon, SettingsIcon } from "lucide-react";

import { authClient } from "@/lib/auth/client";
import { useSession } from "@/lib/auth/session-client";
import { notifyError } from "@/lib/ui/notify";
import { parseUser } from "@/lib/user/profile";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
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
  image: string | null;
  initials: string;
  isAdmin: boolean;
};

function AccountSummary({
  name,
  displayUsername,
  email,
  image,
  initials,
  isAdmin,
}: AccountSummaryProps) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <UserAvatar name={name} image={image} initials={initials} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 text-sm text-foreground">
          <span className="truncate">{displayUsername ?? name}</span>
          {isAdmin ? <Badge variant="default">Admin</Badge> : null}
        </span>
        {email ? (
          <span className="block truncate font-normal">{email}</span>
        ) : null}
      </span>
    </span>
  );
}

export function UserMenu() {
  const router = useRouter();
  const { data: session } = useSession();

  const {
    name,
    displayUsername,
    email,
    image,
    initials,
    isAdmin: isAdminUser,
  } = parseUser(session?.user);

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
            data-tour="user-menu"
          />
        }
      >
        <UserAvatar name={name} image={image} initials={initials} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <AccountSummary
              name={name}
              displayUsername={displayUsername}
              email={email}
              image={image}
              initials={initials}
              isAdmin={isAdminUser}
            />
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/?tour=1" />}>
            <CompassIcon />
            Take a tour
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/settings" />}>
            <SettingsIcon />
            Settings
          </DropdownMenuItem>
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
