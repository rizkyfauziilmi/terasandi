"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  KeyRoundIcon,
  TriangleAlertIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import useSWR from "swr";
import type { RowSelectionState, SortingState } from "@tanstack/react-table";

import {
  DataTable,
  DataTableNoResults,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table";
import { authClient } from "@/lib/auth/client";
import { parseGbInput, toGbString } from "@/lib/files/gb-input";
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
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TableCell, TableRow } from "@/components/ui/table";
import { getUserStorage, updateUserQuota } from "../actions";
import { quotaSchema, type QuotaValues } from "./quota-schema";
import { createUserColumns, type UserTableRow } from "./user-columns";
import {
  createUserSchema,
  resetPasswordSchema,
  type CreateUserValues,
  type ResetPasswordValues,
} from "./user-schema";
import type { ConfirmAction, ManagedUser, UserRole } from "./user-types";

const TOAST_ID = "dashboard-users";

type BulkUserAction = "revoke" | "remove";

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
  onBulkConfirm: (
    action: BulkUserAction,
    users: ManagedUser[],
  ) => Promise<void>;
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
  onBulkConfirm,
}: UserManagementCardProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [bulkAction, setBulkAction] = useState<{
    action: BulkUserAction;
    users: ManagedUser[];
  } | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const rows = useMemo<UserTableRow[]>(
    () =>
      users.map((member) => ({
        member,
        storage: storageByUser.get(member.id),
        isSelf: member.id === currentUserId,
        isRoot: member.id === rootUserId,
      })),
    [users, storageByUser, currentUserId, rootUserId],
  );
  const columns = useMemo(
    () =>
      createUserColumns({
        onRoleChange,
        onQuotaChange,
        onResetPassword,
        onConfirm,
      }),
    [onRoleChange, onQuotaChange, onResetPassword, onConfirm],
  );
  const table = useDataTable({
    data: rows,
    columns,
    getRowId: (row) => row.member.id,
    enableRowSelection: (row) => !row.original.isSelf && !row.original.isRoot,
    state: { rowSelection, sorting },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
  });

  const selectedMembers = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original.member);
  const searchQuery =
    (table.getColumn("member")?.getFilterValue() as string | undefined) ?? "";
  const filteredCount = table.getFilteredRowModel().rows.length;
  const bulkCount = bulkAction?.users.length ?? 0;
  const bulkIsRemove = bulkAction?.action === "remove";
  const bulkName =
    bulkAction?.users.length === 1 ? bulkAction.users[0].name : null;

  async function confirmBulk() {
    if (!bulkAction || bulkPending) return;

    const current = bulkAction;

    setBulkPending(true);

    try {
      await onBulkConfirm(current.action, current.users);
    } finally {
      setBulkPending(false);
      setBulkAction(null);
      setRowSelection({});
    }
  }

  return (
    <>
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
        <CardContent className="flex flex-col gap-3 px-0">
          <DataTableToolbar
            table={table}
            searchColumn="member"
            searchPlaceholder="Search users"
            toolbarEnd={
              selectedMembers.length > 0 ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={bulkPending}
                    onClick={() =>
                      setBulkAction({
                        action: "revoke",
                        users: selectedMembers,
                      })
                    }
                  >
                    <KeyRoundIcon />
                    Revoke sessions
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={bulkPending}
                    onClick={() =>
                      setBulkAction({
                        action: "remove",
                        users: selectedMembers,
                      })
                    }
                  >
                    <UserMinusIcon />
                    Remove access
                  </Button>
                </>
              ) : null
            }
          />
          {filteredCount > 0 || rows.length === 0 ? (
            <>
              <DataTable
                table={table}
                rowClassName="h-12"
                emptyRow={
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={table.getVisibleLeafColumns().length}
                      className="h-16 pl-4 text-muted-foreground"
                    >
                      {loading
                        ? "Loading users..."
                        : error
                          ? "Failed to load users."
                          : "No users yet."}
                    </TableCell>
                  </TableRow>
                }
              />
              <DataTablePagination table={table} itemLabel="user" />
            </>
          ) : (
            <DataTableNoResults
              query={searchQuery}
              onClear={() => table.getColumn("member")?.setFilterValue("")}
              itemLabel="users"
            />
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={bulkAction !== null}
        onOpenChange={(open) => {
          if (!open && !bulkPending) setBulkAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {bulkIsRemove
                ? bulkCount === 1
                  ? "Remove access?"
                  : `Remove ${bulkCount} users?`
                : bulkCount === 1
                  ? "Revoke sessions?"
                  : `Revoke sessions for ${bulkCount} users?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bulkIsRemove
                ? bulkCount === 1
                  ? `This permanently deletes ${bulkName}'s account, their sessions, and every file they uploaded. This cannot be undone.`
                  : `This permanently deletes the ${bulkCount} selected users' accounts, their sessions, and every file they uploaded. This cannot be undone.`
                : bulkCount === 1
                  ? `All active sessions for ${bulkName} will be signed out.`
                  : `All active sessions for the ${bulkCount} selected users will be signed out.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={bulkIsRemove ? "destructive" : "default"}
              disabled={bulkPending}
              onClick={() => void confirmBulk()}
            >
              {bulkPending
                ? bulkIsRemove
                  ? "Removing…"
                  : "Revoking…"
                : bulkIsRemove
                  ? bulkCount === 1
                    ? "Remove access"
                    : "Remove users"
                  : "Revoke sessions"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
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
  const quotaValue = quotaInput.trim() === "" ? NaN : parseGbInput(quotaInput);
  const belowUsage =
    storage !== undefined &&
    Number.isFinite(quotaValue) &&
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
        quotaGb: toGbString(storage.quotaBytes),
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
                  <InputGroup>
                    <InputGroupInput
                      {...field}
                      id="quota-gb"
                      type="text"
                      inputMode="decimal"
                      aria-invalid={fieldState.invalid}
                    />
                    <InputGroupAddon align="inline-end">GB</InputGroupAddon>
                  </InputGroup>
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

  const storageByUser = useMemo(
    () => new Map(storage.map((item) => [item.userId, item])),
    [storage],
  );

  function refresh() {
    void mutate();
    void mutateStorage();
  }

  async function handleQuotaChange(values: QuotaValues) {
    if (!quotaUser) {
      return;
    }

    const quotaGb = parseGbInput(values.quotaGb);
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

  async function handleBulkConfirm(
    action: BulkUserAction,
    targets: ManagedUser[],
  ) {
    const results = await Promise.all(
      targets.map(async (target) => {
        const { error } =
          action === "revoke"
            ? await authClient.admin.revokeUserSessions({ userId: target.id })
            : await authClient.admin.removeUser({ userId: target.id });

        return { user: target, error };
      }),
    );
    const succeeded = results.filter((result) => !result.error);
    const failed = results.length - succeeded.length;

    if (failed > 0) {
      notifyError(
        succeeded.length === 0
          ? action === "revoke"
            ? "Failed to revoke sessions"
            : "Failed to remove users"
          : `${succeeded.length} of ${targets.length} ${
              action === "revoke" ? "sessions revoked" : "users removed"
            }`,
        TOAST_ID,
      );
    }

    if (succeeded.length === 0) {
      return;
    }

    if (action === "revoke") {
      notifySuccess(
        succeeded.length === 1
          ? `Sessions revoked for ${succeeded[0].user.name}.`
          : `Sessions revoked for ${succeeded.length} users.`,
        TOAST_ID,
      );
      return;
    }

    notifySuccess(
      succeeded.length === 1
        ? `${succeeded[0].user.name} was removed.`
        : `${succeeded.length} users were removed.`,
      TOAST_ID,
    );
    refresh();
    router.refresh();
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
        onBulkConfirm={handleBulkConfirm}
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
