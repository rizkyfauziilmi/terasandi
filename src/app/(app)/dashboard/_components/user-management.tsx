"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleCheckIcon,
  HardDriveIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  UserCogIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import useSWR from "swr";

import { authClient } from "@/lib/auth/client";
import { BYTES_PER_GB, formatBytes } from "@/lib/files/record";
import type { UserStorageSummary } from "@/lib/queries/storage";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { parseUser } from "@/lib/user/profile";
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
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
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
import { getUserStorage, updateUserQuota } from "../actions";
import { quotaSchema, type QuotaValues } from "./quota-schema";
import {
  createUserSchema,
  resetPasswordSchema,
  type CreateUserValues,
  type ResetPasswordValues,
} from "./user-schema";
import type { ConfirmAction, ManagedUser, UserRole } from "./user-types";

const TOAST_ID = "dashboard-users";

function roleLabel(role?: string | null) {
  if (!role) {
    return "User";
  }

  return role
    .split(",")
    .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
    .join(", ");
}

type MemberRowProps = {
  member: ManagedUser;
  storage: UserStorageSummary | undefined;
  isSelf: boolean;
  isRoot: boolean;
  onRoleChange: (member: ManagedUser, role: UserRole) => void;
  onQuotaChange: (member: ManagedUser) => void;
  onResetPassword: (member: ManagedUser) => void;
  onConfirm: (action: ConfirmAction) => void;
};

function MemberRow({
  member,
  storage,
  isSelf,
  isRoot,
  onRoleChange,
  onQuotaChange,
  onResetPassword,
  onConfirm,
}: MemberRowProps) {
  const memberUser = parseUser(member);
  const memberIsAdmin = memberUser.isAdmin;
  const overQuota = storage ? storage.usedBytes > storage.quotaBytes : false;

  return (
    <TableRow className="h-12">
      <TableCell className="max-w-0 pl-4">
        <div className="flex items-center gap-2">
          <Avatar size="sm">
            <AvatarFallback>{memberUser.initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">
                {memberUser.displayUsername ?? memberUser.name}
              </span>
              {isRoot ? <Badge variant="default">Root</Badge> : null}
              {isSelf ? <Badge variant="outline">You</Badge> : null}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {memberUser.email}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant={memberIsAdmin ? "secondary" : "outline"}>
          {memberIsAdmin ? <ShieldCheckIcon /> : <UserCogIcon />}
          {roleLabel(memberUser.role)}
        </Badge>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        {storage ? (
          <span
            className={
              overQuota
                ? "text-xs text-destructive tabular-nums"
                : "text-xs text-muted-foreground tabular-nums"
            }
          >
            {formatBytes(storage.usedBytes)} / {formatBytes(storage.quotaBytes)}
            {overQuota ? " (over quota)" : ""}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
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
                    onRoleChange(member, "user");
                    return;
                  }

                  onConfirm({ action: "make-admin", user: member });
                }}
                disabled={isSelf}
              >
                <UserCogIcon />
                Make {memberIsAdmin ? "user" : "admin"}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onClick={() => onQuotaChange(member)}
              disabled={!storage}
            >
              <HardDriveIcon />
              Change storage quota
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onResetPassword(member)}>
              <KeyRoundIcon />
              Reset password
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onConfirm({ action: "revoke", user: member })}
              disabled={isSelf}
            >
              <UserMinusIcon />
              Revoke sessions
            </DropdownMenuItem>
            {!isRoot ? (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onConfirm({ action: "remove", user: member })}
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
}

type UserManagementCardProps = {
  users: ManagedUser[];
  storageByUser: Map<string, UserStorageSummary>;
  loading: boolean;
  error: unknown;
  currentUserId: string | null;
  rootUserId: string | undefined;
  onCreate: () => void;
  onRoleChange: (member: ManagedUser, role: UserRole) => void;
  onQuotaChange: (member: ManagedUser) => void;
  onResetPassword: (member: ManagedUser) => void;
  onConfirm: (action: ConfirmAction) => void;
};

function UserManagementCard({
  users,
  storageByUser,
  loading,
  error,
  currentUserId,
  rootUserId,
  onCreate,
  onRoleChange,
  onQuotaChange,
  onResetPassword,
  onConfirm,
}: UserManagementCardProps) {
  return (
    <Card>
      <CardHeader className="border-b [.border-b]:pb-4">
        <CardTitle>User management</CardTitle>
        <CardDescription>People with access to this drive.</CardDescription>
        <CardAction>
          <Button size="sm" onClick={onCreate}>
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
              <TableHead className="hidden md:table-cell">Storage</TableHead>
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
                  colSpan={5}
                  className="h-16 pl-4 text-muted-foreground"
                >
                  Loading users...
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-16 pl-4 text-muted-foreground"
                >
                  Failed to load users.
                </TableCell>
              </TableRow>
            ) : (
              users.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  storage={storageByUser.get(member.id)}
                  isSelf={member.id === currentUserId}
                  isRoot={member.id === rootUserId}
                  onRoleChange={onRoleChange}
                  onQuotaChange={onQuotaChange}
                  onResetPassword={onResetPassword}
                  onConfirm={onConfirm}
                />
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

type CreateUserSheetProps = {
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateUserValues) => void;
};

function CreateUserSheet({
  open,
  pending,
  onOpenChange,
  onSubmit,
}: CreateUserSheetProps) {
  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { username: "", email: "", password: "" },
  });

  useEffect(() => {
    if (!open) {
      form.reset();
    }
  }, [open, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Create user</SheetTitle>
          <SheetDescription>
            The new user signs in with this email or username, plus their
            password.
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-1 flex-col justify-between gap-6 px-4"
        >
          <FieldGroup>
            <Controller
              name="username"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-username">Username</FieldLabel>
                  <Input
                    {...field}
                    id="create-username"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="email"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-email">Email</FieldLabel>
                  <Input
                    {...field}
                    id="create-email"
                    type="email"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="password"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-password">Password</FieldLabel>
                  <Input
                    {...field}
                    id="create-password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating..." : "Create user"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type ResetPasswordSheetProps = {
  user: ManagedUser | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: ResetPasswordValues) => void;
};

function ResetPasswordSheet({
  user,
  pending,
  onOpenChange,
  onSubmit,
}: ResetPasswordSheetProps) {
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    form.reset();
  }, [user, form]);

  return (
    <Sheet
      open={user !== null}
      onOpenChange={(open) => {
        if (!open) {
          onOpenChange(false);
        }
      }}
    >
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Reset password</SheetTitle>
          <SheetDescription>
            Set a new password for {user?.name}.
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-1 flex-col justify-between gap-6 px-4"
        >
          <FieldGroup>
            <Controller
              name="newPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="reset-password">New password</FieldLabel>
                  <Input
                    {...field}
                    id="reset-password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="confirmPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="reset-confirm-password">
                    Confirm password
                  </FieldLabel>
                  <Input
                    {...field}
                    id="reset-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Reset password"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type QuotaSheetProps = {
  user: ManagedUser | null;
  storage: UserStorageSummary | undefined;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: QuotaValues) => void;
};

function QuotaSheet({
  user,
  storage,
  pending,
  onOpenChange,
  onSubmit,
}: QuotaSheetProps) {
  const form = useForm<QuotaValues>({
    resolver: zodResolver(quotaSchema),
    defaultValues: { quotaGb: "" },
  });
  const quotaInput = useWatch({ control: form.control, name: "quotaGb" });
  const quotaValue = quotaInput.trim() === "" ? NaN : Number(quotaInput);
  const belowUsage =
    storage !== undefined &&
    Number.isInteger(quotaValue) &&
    quotaValue * BYTES_PER_GB < storage.usedBytes;

  const openedUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      openedUserId.current = null;
      return;
    }

    // Only reset when the sheet opens for a user, not when SWR refetches.
    if (storage && openedUserId.current !== user.id) {
      openedUserId.current = user.id;
      form.reset({
        quotaGb: String(Math.floor(storage.quotaBytes / BYTES_PER_GB)),
      });
    }
  }, [user, storage, form]);

  return (
    <Sheet
      open={user !== null}
      onOpenChange={(open) => {
        if (!open) {
          onOpenChange(false);
        }
      }}
    >
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Change storage quota</SheetTitle>
          <SheetDescription>
            Set the upload limit for {user?.name}. Currently using{" "}
            {storage ? formatBytes(storage.usedBytes) : "an unknown amount"}.
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-1 flex-col justify-between gap-6 px-4"
        >
          <FieldGroup>
            <Controller
              name="quotaGb"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="quota-gb">Quota (GB)</FieldLabel>
                  <Input
                    {...field}
                    id="quota-gb"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            {belowUsage ? (
              <p className="flex items-start gap-1.5 text-sm text-destructive">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                This is below the user&apos;s current usage. Existing files stay
                available, but new uploads are blocked.
              </p>
            ) : null}
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save quota"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type ConfirmActionDialogProps = {
  action: ConfirmAction | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

function ConfirmActionDialog({
  action,
  onOpenChange,
  onConfirm,
}: ConfirmActionDialogProps) {
  const title =
    action?.action === "remove"
      ? "Remove access?"
      : action?.action === "make-admin"
        ? "Make admin?"
        : "Revoke sessions?";
  const description =
    action?.action === "remove"
      ? `This permanently deletes ${action.user.name}'s account, their sessions, and every file they uploaded. This cannot be undone.`
      : action?.action === "make-admin"
        ? `${action.user.name} will get full admin access.`
        : `All active sessions for ${action?.user.name} will be signed out.`;
  const label =
    action?.action === "remove"
      ? "Remove access"
      : action?.action === "make-admin"
        ? "Make admin"
        : "Revoke sessions";

  return (
    <AlertDialog
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) {
          onOpenChange(false);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={action?.action === "remove" ? "destructive" : "default"}
            onClick={onConfirm}
          >
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function UserManagement() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const currentUser = parseUser(session?.user);
  const isAdmin = currentUser.isAdmin;

  const [createOpen, setCreateOpen] = useState(false);
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);
  const [quotaUser, setQuotaUser] = useState<ManagedUser | null>(null);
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

  const { data: storage = [], mutate: mutateStorage } = useSWR<
    UserStorageSummary[]
  >(
    isAdmin ? "admin/storage" : null,
    async () => {
      const result = await getUserStorage();

      if (result.error || !result.storage) {
        throw new Error(result.error ?? "Failed to load storage");
      }

      return result.storage;
    },
    {
      onError: (error: Error) => notifyError(error.message, TOAST_ID),
    },
  );

  const storageByUser = new Map(storage.map((item) => [item.userId, item]));

  function refresh() {
    void mutate();
    void mutateStorage();
  }

  async function handleQuotaChange(values: QuotaValues) {
    if (!quotaUser) {
      return;
    }

    const quotaGb = Number(values.quotaGb);
    setPending(true);
    const result = await updateUserQuota({
      userId: quotaUser.id,
      quotaGb,
    });
    setPending(false);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    notifySuccess(
      `${quotaUser.name} now has ${formatBytes(quotaGb * BYTES_PER_GB)}.`,
      TOAST_ID,
    );
    setQuotaUser(null);
    refresh();
  }

  async function handleCreate({ email, username, password }: CreateUserValues) {
    setPending(true);
    const { error } = await authClient.admin.createUser({
      name: username,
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

    notifySuccess(`${username} can now sign in.`, TOAST_ID);
    setCreateOpen(false);
    refresh();
    router.refresh();
  }

  async function handleResetPassword({ newPassword }: ResetPasswordValues) {
    if (!resetUser) {
      return;
    }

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
    router.refresh();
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
    <>
      <UserManagementCard
        users={users}
        storageByUser={storageByUser}
        loading={loading}
        error={error}
        currentUserId={currentUser.id}
        rootUserId={users[0]?.id}
        onCreate={() => setCreateOpen(true)}
        onRoleChange={handleRoleChange}
        onQuotaChange={setQuotaUser}
        onResetPassword={setResetUser}
        onConfirm={setConfirmAction}
      />

      <CreateUserSheet
        open={createOpen}
        pending={pending}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
      />

      <QuotaSheet
        user={quotaUser}
        storage={quotaUser ? storageByUser.get(quotaUser.id) : undefined}
        pending={pending}
        onOpenChange={(open) => {
          if (!open) {
            setQuotaUser(null);
          }
        }}
        onSubmit={handleQuotaChange}
      />

      <ResetPasswordSheet
        user={resetUser}
        pending={pending}
        onOpenChange={(open) => {
          if (!open) {
            setResetUser(null);
          }
        }}
        onSubmit={handleResetPassword}
      />

      <ConfirmActionDialog
        action={confirmAction}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
          }
        }}
        onConfirm={handleConfirm}
      />
    </>
  );
}
