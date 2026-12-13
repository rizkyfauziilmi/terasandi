"use client";

import {
  CircleCheckIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useState } from "react";
import useSWR from "swr";

import { authClient } from "@/lib/auth-client";
import { parseUser } from "@/lib/user";
import { notifyError, notifySuccess } from "@/lib/notify";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createUserSchema, resetPasswordSchema } from "./settings-schema";
import type { ConfirmAction, ManagedUser, UserRole } from "./settings-types";

const TOAST_ID = "settings-users";

function roleLabel(role?: string | null) {
  if (!role) {
    return "User";
  }

  return role
    .split(",")
    .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
    .join(", ");
}

export function SettingsView() {
  const { data: session } = authClient.useSession();
  const currentUser = parseUser(session?.user);
  const isAdmin = currentUser.isAdmin;

  const [createOpen, setCreateOpen] = useState(false);
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  const {
    data: users = [],
    error,
    isLoading: loading,
    mutate,
  } = useSWR<ManagedUser[]>(
    isAdmin ? "admin/users" : null,
    async () => {
      const { data, error } = await authClient.admin.listUsers({
        query: { limit: 100, sortBy: "createdAt", sortDirection: "asc" },
      });

      if (error) {
        throw new Error(error.message ?? "Failed to load users");
      }

      return (data?.users ?? []) as ManagedUser[];
    },
    {
      onError: (error: Error) => notifyError(error.message, TOAST_ID),
    },
  );

  function refresh() {
    void mutate();
  }

  const rootUserId = users[0]?.id;
  const confirmTitle =
    confirmAction?.action === "remove"
      ? "Remove access?"
      : confirmAction?.action === "make-admin"
        ? "Make admin?"
        : "Revoke sessions?";
  const confirmDescription =
    confirmAction?.action === "remove"
      ? `This deletes ${confirmAction.user.name}'s account. This cannot be undone.`
      : confirmAction?.action === "make-admin"
        ? `${confirmAction.user.name} will get full admin access.`
        : `All active sessions for ${confirmAction?.user.name} will be signed out.`;
  const confirmLabel =
    confirmAction?.action === "remove"
      ? "Remove access"
      : confirmAction?.action === "make-admin"
        ? "Make admin"
        : "Revoke sessions";

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = createUserSchema.safeParse({
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      username: String(form.get("username") ?? ""),
      password: String(form.get("password") ?? ""),
    });

    if (!parsed.success) {
      notifyError(
        parsed.error.issues[0]?.message ?? "Invalid user details",
        TOAST_ID,
      );
      return;
    }

    const { name, email, username, password } = parsed.data;

    setPending(true);
    const { error } = await authClient.admin.createUser({
      name,
      email,
      password,
      role: "user",
      data: { username },
    });
    setPending(false);

    if (error) {
      notifyError(error.message ?? "Failed to create user", TOAST_ID);
      return;
    }

    notifySuccess(`${name} can now sign in.`, TOAST_ID);
    setCreateOpen(false);
    refresh();
  }

  async function handleResetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetUser) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const parsed = resetPasswordSchema.safeParse({
      newPassword: String(form.get("newPassword") ?? ""),
      confirmPassword: String(form.get("confirmPassword") ?? ""),
    });

    if (!parsed.success) {
      notifyError(
        parsed.error.issues[0]?.message ?? "Invalid password",
        TOAST_ID,
      );
      return;
    }

    const { newPassword } = parsed.data;

    setPending(true);
    const { error } = await authClient.admin.setUserPassword({
      userId: resetUser.id,
      newPassword,
    });
    setPending(false);

    if (error) {
      notifyError(error.message ?? "Failed to reset password", TOAST_ID);
      return;
    }

    notifySuccess(`Password reset for ${resetUser.name}.`, TOAST_ID);
    setResetUser(null);
  }

  async function handleRoleChange(user: ManagedUser, role: UserRole) {
    const { error } = await authClient.admin.setRole({
      userId: user.id,
      role,
    });

    if (error) {
      notifyError(error.message ?? "Failed to change role", TOAST_ID);
      return;
    }

    notifySuccess(`${user.name} is now ${role}.`, TOAST_ID);
    refresh();
  }

  async function handleRevokeSessions(user: ManagedUser) {
    const { error } = await authClient.admin.revokeUserSessions({
      userId: user.id,
    });

    if (error) {
      notifyError(error.message ?? "Failed to revoke sessions", TOAST_ID);
      return;
    }

    notifySuccess(`Sessions revoked for ${user.name}.`, TOAST_ID);
  }

  async function handleRemove(user: ManagedUser) {
    const { error } = await authClient.admin.removeUser({ userId: user.id });

    if (error) {
      notifyError(error.message ?? "Failed to remove user", TOAST_ID);
      return;
    }

    notifySuccess(`${user.name} was removed.`, TOAST_ID);
    refresh();
  }

  async function handleConfirm() {
    const current = confirmAction;

    if (!current) {
      return;
    }

    setConfirmAction(null);

    if (current.action === "revoke") {
      await handleRevokeSessions(current.user);
      return;
    }

    if (current.action === "make-admin") {
      await handleRoleChange(current.user, "admin");
      return;
    }

    await handleRemove(current.user);
  }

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
              <Input id="settings-name" value={currentUser.name} readOnly />
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-username">Username</FieldLabel>
              <Input
                id="settings-username"
                value={currentUser.username ?? ""}
                readOnly
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-email">Email</FieldLabel>
              <Input
                id="settings-email"
                type="email"
                value={currentUser.email}
                readOnly
              />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      {isAdmin ? (
        <Card>
          <CardHeader className="border-b [.border-b]:pb-4">
            <CardTitle>User management</CardTitle>
            <CardDescription>People with access to this drive.</CardDescription>
            <CardAction>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <UserPlusIcon />
                Create user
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
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-16 pl-4 text-muted-foreground"
                    >
                      Loading users...
                    </TableCell>
                  </TableRow>
                ) : error ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-16 pl-4 text-muted-foreground"
                    >
                      Failed to load users.
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((member) => {
                    const memberUser = parseUser(member);
                    const memberIsAdmin = memberUser.isAdmin;
                    const isSelf = member.id === currentUser.id;
                    const isRoot = member.id === rootUserId;

                    return (
                      <TableRow key={member.id} className="h-12">
                        <TableCell className="max-w-0 pl-4">
                          <div className="flex items-center gap-2">
                            <Avatar size="sm">
                              <AvatarFallback>
                                {memberUser.initials}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-medium">
                                  {memberUser.name}
                                </span>
                                {isRoot ? (
                                  <Badge variant="default">Root</Badge>
                                ) : null}
                                {isSelf ? (
                                  <Badge variant="outline">You</Badge>
                                ) : null}
                              </div>
                              <div className="truncate text-xs text-muted-foreground">
                                {memberUser.username}
                                {memberUser.username && memberUser.email
                                  ? " · "
                                  : null}
                                {memberUser.email}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={memberIsAdmin ? "secondary" : "outline"}
                          >
                            {memberIsAdmin ? (
                              <ShieldCheckIcon />
                            ) : (
                              <UserCogIcon />
                            )}
                            {roleLabel(memberUser.role)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <Badge variant="outline">
                            <CircleCheckIcon />
                            Active
                          </Badge>
                        </TableCell>
                        <TableCell className="w-10 pr-4">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label={`Actions for ${memberUser.name}`}
                                />
                              }
                            >
                              <MoreHorizontalIcon />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {!isRoot ? (
                                <DropdownMenuItem
                                  onClick={() => {
                                    if (memberIsAdmin) {
                                      void handleRoleChange(member, "user");
                                      return;
                                    }

                                    setConfirmAction({
                                      action: "make-admin",
                                      user: member,
                                    });
                                  }}
                                  disabled={isSelf}
                                >
                                  <UserCogIcon />
                                  Make {memberIsAdmin ? "user" : "admin"}
                                </DropdownMenuItem>
                              ) : null}
                              <DropdownMenuItem
                                onClick={() => setResetUser(member)}
                              >
                                <KeyRoundIcon />
                                Reset password
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setConfirmAction({
                                    action: "revoke",
                                    user: member,
                                  })
                                }
                                disabled={isSelf}
                              >
                                <UserMinusIcon />
                                Revoke sessions
                              </DropdownMenuItem>
                              {!isRoot ? (
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() =>
                                    setConfirmAction({
                                      action: "remove",
                                      user: member,
                                    })
                                  }
                                  disabled={isSelf}
                                >
                                  <UserMinusIcon />
                                  Remove access
                                </DropdownMenuItem>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Create user</SheetTitle>
            <SheetDescription>
              The new user signs in with this email or username, plus their
              password.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={handleCreate}
            className="flex flex-1 flex-col justify-between gap-6 px-4"
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="create-name">Name</FieldLabel>
                <Input id="create-name" name="name" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="create-username">Username</FieldLabel>
                <Input
                  id="create-username"
                  name="username"
                  autoComplete="off"
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_.]+"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="create-email">Email</FieldLabel>
                <Input
                  id="create-email"
                  name="email"
                  type="email"
                  autoComplete="off"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="create-password">Password</FieldLabel>
                <Input
                  id="create-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </Field>
            </FieldGroup>
            <SheetFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating..." : "Create user"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet
        open={resetUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetUser(null);
          }
        }}
      >
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Reset password</SheetTitle>
            <SheetDescription>
              Set a new password for {resetUser?.name}.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={handleResetPassword}
            className="flex flex-1 flex-col justify-between gap-6 px-4"
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="reset-password">New password</FieldLabel>
                <Input
                  id="reset-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="reset-confirm-password">
                  Confirm password
                </FieldLabel>
                <Input
                  id="reset-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </Field>
            </FieldGroup>
            <SheetFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving..." : "Reset password"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={
                confirmAction?.action === "remove" ? "destructive" : "default"
              }
              onClick={handleConfirm}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
