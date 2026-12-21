"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  BanIcon,
  TriangleAlertIcon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useSession } from "@/lib/auth/session-client";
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { updateUserQuota } from "../actions";
import { BAN_DURATION_OPTIONS, banSchema, type BanValues } from "./ban-schema";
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

type UserManagementCardProps = {
  users: ManagedUser[];
  storageByUser: Map<string, UserStorageSummary>;
  error: unknown;
  currentUserId: string | null;
  rootUserId: string | undefined;
  onCreate: () => void;
  onRoleChange: (member: ManagedUser, role: UserRole) => void;
  onQuotaChange: (member: ManagedUser) => void;
  onResetPassword: (member: ManagedUser) => void;
  onBan: (member: ManagedUser) => void;
  onImpersonate: (member: ManagedUser) => void;
  onConfirm: (action: ConfirmAction) => void;
  onBulkConfirm: (users: ManagedUser[]) => Promise<void>;
};

function UserManagementCard({
  users,
  storageByUser,
  error,
  currentUserId,
  rootUserId,
  onCreate,
  onRoleChange,
  onQuotaChange,
  onResetPassword,
  onBan,
  onImpersonate,
  onConfirm,
  onBulkConfirm,
}: UserManagementCardProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [bulkUsers, setBulkUsers] = useState<ManagedUser[] | null>(null);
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
        onBan,
        onImpersonate,
        onConfirm,
      }),
    [
      onRoleChange,
      onQuotaChange,
      onResetPassword,
      onBan,
      onImpersonate,
      onConfirm,
    ],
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
  const bulkCount = bulkUsers?.length ?? 0;
  const bulkName = bulkUsers?.length === 1 ? bulkUsers[0].name : null;

  async function confirmBulk() {
    if (!bulkUsers || bulkPending) return;

    const current = bulkUsers;

    setBulkPending(true);

    try {
      await onBulkConfirm(current);
    } finally {
      setBulkPending(false);
      setBulkUsers(null);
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
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={bulkPending}
                  onClick={() => setBulkUsers(selectedMembers)}
                >
                  <UserMinusIcon />
                  Remove access
                </Button>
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
                      {error ? "Failed to load users." : "No users yet."}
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
        open={bulkUsers !== null}
        onOpenChange={(open) => {
          if (!open && !bulkPending) setBulkUsers(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {bulkCount === 1
                ? "Remove access?"
                : `Remove ${bulkCount} users?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bulkCount === 1
                ? `This permanently deletes ${bulkName}'s account, their sessions, and every file they uploaded. This cannot be undone.`
                : `This permanently deletes the ${bulkCount} selected users' accounts, their sessions, and every file they uploaded. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={bulkPending}
              onClick={() => void confirmBulk()}
            >
              {bulkPending
                ? "Removing…"
                : bulkCount === 1
                  ? "Remove access"
                  : "Remove users"}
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

type BanSheetProps = {
  user: ManagedUser | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: BanValues) => void;
};

function BanSheet({ user, pending, onOpenChange, onSubmit }: BanSheetProps) {
  const form = useForm<BanValues>({
    resolver: zodResolver(banSchema),
    defaultValues: { reason: "", duration: "permanent" },
  });

  useEffect(() => {
    form.reset({ reason: "", duration: "permanent" });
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
          <SheetTitle>Ban user</SheetTitle>
          <SheetDescription>
            {user?.name} will be signed out everywhere and blocked from signing
            in until unbanned.
          </SheetDescription>
        </SheetHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-1 flex-col justify-between gap-6 px-4"
        >
          <FieldGroup>
            <Controller
              name="reason"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="ban-reason">Reason</FieldLabel>
                  <Textarea
                    {...field}
                    id="ban-reason"
                    placeholder="Optional note for the ban"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="duration"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="ban-duration">Duration</FieldLabel>
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      if (value) {
                        field.onChange(value);
                      }
                    }}
                  >
                    <SelectTrigger
                      id="ban-duration"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue>
                        {(value: string) =>
                          BAN_DURATION_OPTIONS.find(
                            (option) => option.value === value,
                          )?.label ?? "Permanent"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectGroup>
                        {BAN_DURATION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" variant="destructive" disabled={pending}>
              <BanIcon />
              {pending ? "Banning..." : "Ban user"}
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
        : "Unban user?";
  const description =
    action?.action === "remove"
      ? `This permanently deletes ${action.user.name}'s account, their sessions, and every file they uploaded. This cannot be undone.`
      : action?.action === "make-admin"
        ? `${action.user.name} will get full admin access.`
        : `${action?.user.name} will be able to sign in again.`;
  const label =
    action?.action === "remove"
      ? "Remove access"
      : action?.action === "make-admin"
        ? "Make admin"
        : "Unban user";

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

export function UserManagementSkeleton() {
  return (
    <Card aria-hidden="true">
      <CardHeader className="border-b [.border-b]:pb-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
        <CardAction>
          <Skeleton className="h-8 w-28 rounded-lg" />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-0">
        <div className="flex flex-wrap items-center gap-2 px-4">
          <Skeleton className="h-8 w-full max-w-64 rounded-lg" />
          <Skeleton className="ml-auto h-8 w-24 rounded-lg" />
        </div>
        <div className="border-y">
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="flex h-12 items-center gap-4 border-b px-4 last:border-b-0"
            >
              <Skeleton className="size-4 shrink-0 rounded" />
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton className="size-7 shrink-0 rounded-full" />
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
              <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
              <Skeleton className="hidden h-4 w-20 md:block" />
              <Skeleton className="hidden h-5 w-16 rounded-full sm:block" />
              <Skeleton className="size-7 shrink-0 rounded-lg" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4 px-4">
          <Skeleton className="h-4 w-32" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function UserManagement({
  initialUsers,
  initialStorage,
}: {
  initialUsers: ManagedUser[];
  initialStorage: UserStorageSummary[];
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const currentUser = parseUser(session?.user);
  const isAdmin = currentUser.isAdmin;

  const [createOpen, setCreateOpen] = useState(false);
  const [resetUser, setResetUser] = useState<ManagedUser | null>(null);
  const [quotaUser, setQuotaUser] = useState<ManagedUser | null>(null);
  const [banUser, setBanUser] = useState<ManagedUser | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  const {
    data: users = [],
    error,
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
      fallbackData: initialUsers,
      onError: (error: Error) => notifyError(error.message, TOAST_ID),
    },
  );

  const { data: storage = [], mutate: mutateStorage } = useSWR<
    UserStorageSummary[]
  >(
    isAdmin ? "admin/storage" : null,
    async () => {
      const response = await fetch("/api/dashboard/storage");

      if (!response.ok) {
        throw new Error("Failed to load storage");
      }

      return (await response.json()) as UserStorageSummary[];
    },
    {
      fallbackData: initialStorage,
      onError: (error: Error) => notifyError(error.message, TOAST_ID),
    },
  );

  const storageByUser = useMemo(
    () => new Map(storage.map((item) => [item.userId, item])),
    [storage],
  );

  const refresh = useCallback(() => {
    void mutate();
    void mutateStorage();
  }, [mutate, mutateStorage]);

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

  const handleRoleChange = useCallback(
    async (user: ManagedUser, role: UserRole) => {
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
    },
    [refresh],
  );

  async function handleBan(values: BanValues) {
    if (!banUser) {
      return;
    }

    const banExpiresIn =
      values.duration === "permanent" ? undefined : Number(values.duration);
    const banReason = values.reason.trim() || undefined;

    setPending(true);
    const { error } = await authClient.admin.banUser({
      userId: banUser.id,
      banReason,
      banExpiresIn,
    });
    setPending(false);

    if (error) {
      notifyError(error.message ?? "Failed to ban user", TOAST_ID);
      return;
    }

    notifySuccess(`${banUser.name} was banned.`, TOAST_ID);
    setBanUser(null);
    refresh();
  }

  async function handleUnban(user: ManagedUser) {
    const { error } = await authClient.admin.unbanUser({ userId: user.id });

    if (error) {
      notifyError(error.message ?? "Failed to unban user", TOAST_ID);
      return;
    }

    notifySuccess(`${user.name} was unbanned.`, TOAST_ID);
    refresh();
  }

  const handleImpersonate = useCallback(
    async (user: ManagedUser) => {
      const { error } = await authClient.admin.impersonateUser({
        userId: user.id,
      });

      if (error) {
        notifyError(error.message ?? "Failed to impersonate user", TOAST_ID);
        return;
      }

      notifySuccess(`Impersonating ${user.name}.`, TOAST_ID);
      router.replace("/");
      router.refresh();
    },
    [router],
  );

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

    if (current.action === "make-admin") {
      await handleRoleChange(current.user, "admin");
      return;
    }

    if (current.action === "unban") {
      await handleUnban(current.user);
      return;
    }

    await handleRemove(current.user);
  }

  async function handleBulkConfirm(targets: ManagedUser[]) {
    const results = await Promise.all(
      targets.map(async (target) => {
        const { error } = await authClient.admin.removeUser({
          userId: target.id,
        });

        return { user: target, error };
      }),
    );
    const succeeded = results.filter((result) => !result.error);
    const failed = results.length - succeeded.length;

    if (failed > 0) {
      notifyError(
        succeeded.length === 0
          ? "Failed to remove users"
          : `${succeeded.length} of ${targets.length} users removed`,
        TOAST_ID,
      );
    }

    if (succeeded.length === 0) {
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
        error={error}
        currentUserId={currentUser.id}
        rootUserId={users[0]?.id}
        onCreate={() => setCreateOpen(true)}
        onRoleChange={handleRoleChange}
        onQuotaChange={setQuotaUser}
        onResetPassword={setResetUser}
        onBan={setBanUser}
        onImpersonate={handleImpersonate}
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

      <BanSheet
        user={banUser}
        pending={pending}
        onOpenChange={(open) => {
          if (!open) {
            setBanUser(null);
          }
        }}
        onSubmit={handleBan}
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
