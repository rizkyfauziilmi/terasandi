"use client";

import {
  CircleCheckIcon,
  ClockIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  UserCogIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useMemo } from "react";

import { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/initials";
import { notifyInfo, notifyWarning } from "@/lib/notify";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Member = {
  email: string;
  id: string;
  name: string;
  role: "Admin" | "Member" | "Owner";
  status: "Active" | "Invited";
};

const DEMO_MEMBERS: Member[] = [
  {
    id: "demo-admin",
    name: "Dewi Lestari",
    email: "dewi@terasandi.local",
    role: "Admin",
    status: "Active",
  },
  {
    id: "demo-invited",
    name: "Bagas Pratama",
    email: "bagas@terasandi.local",
    role: "Member",
    status: "Invited",
  },
];

const TOAST_ID = "settings-users";

export function SettingsView() {
  const { data: session } = authClient.useSession();

  const members = useMemo<Member[]>(() => {
    const current = session?.user
      ? [
          {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
            role: "Owner" as const,
            status: "Active" as const,
          },
        ]
      : [];

    return [...current, ...DEMO_MEMBERS];
  }, [session]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your account and who can access this drive.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            Details from your signed-in account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="settings-name">Name</FieldLabel>
              <Input
                id="settings-name"
                value={session?.user.name ?? ""}
                readOnly
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-email">Email</FieldLabel>
              <Input
                id="settings-email"
                type="email"
                value={session?.user.email ?? ""}
                readOnly
              />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>User management</CardTitle>
          <CardDescription>People with access to this drive.</CardDescription>
          <CardAction>
            <Button
              size="sm"
              onClick={() =>
                notifyInfo("Invitations are not connected yet.", TOAST_ID)
              }
            >
              <UserPlusIcon />
              Invite user
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="w-10 pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id} className="h-12">
                  <TableCell className="max-w-0 pl-4">
                    <div className="flex items-center gap-2">
                      <Avatar size="sm">
                        <AvatarFallback>
                          {getInitials(member.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {member.name}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {member.email}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        member.role === "Owner" ? "secondary" : "outline"
                      }
                    >
                      {member.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Badge variant="outline">
                      {member.status === "Active" ? (
                        <CircleCheckIcon />
                      ) : (
                        <ClockIcon />
                      )}
                      {member.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="w-10 pr-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Actions for ${member.name}`}
                          />
                        }
                      >
                        <MoreHorizontalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem
                          onClick={() =>
                            notifyInfo(
                              "Role changes are not connected yet.",
                              TOAST_ID,
                            )
                          }
                        >
                          <UserCogIcon />
                          Change role
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            notifyInfo(
                              "Password resets are not connected yet.",
                              TOAST_ID,
                            )
                          }
                        >
                          <KeyRoundIcon />
                          Reset password
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() =>
                            notifyWarning(
                              `${member.name} was not removed. User removal is not connected yet.`,
                              TOAST_ID,
                            )
                          }
                        >
                          <UserMinusIcon />
                          Remove access
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
