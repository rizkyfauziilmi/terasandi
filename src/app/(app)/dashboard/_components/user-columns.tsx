"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  CircleCheckIcon,
  HardDriveIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserMinusIcon,
} from "lucide-react";

import {
  createDataTableSelectColumn,
  DataTableColumnHeader,
  type DataTableFeatures,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatBytes } from "@/lib/files/record";
import type { UserStorageSummary } from "@/lib/queries/storage";
import { parseUser } from "@/lib/user/profile";
import type { ConfirmAction, ManagedUser, UserRole } from "./user-types";

export type UserTableRow = {
  member: ManagedUser;
  storage: UserStorageSummary | undefined;
  isSelf: boolean;
  isRoot: boolean;
};

type UserColumnActions = {
  onRoleChange: (member: ManagedUser, role: UserRole) => void;
  onQuotaChange: (member: ManagedUser) => void;
  onResetPassword: (member: ManagedUser) => void;
  onConfirm: (action: ConfirmAction) => void;
};

function roleLabel(role?: string | null) {
  if (!role) {
    return "User";
  }

  return role
    .split(",")
    .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
    .join(", ");
}

function UserRowActions({
  row,
  onRoleChange,
  onQuotaChange,
  onResetPassword,
  onConfirm,
}: UserColumnActions & { row: UserTableRow }) {
  const memberUser = parseUser(row.member);
  const memberIsAdmin = memberUser.isAdmin;

  return (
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
        {!row.isRoot ? (
          <DropdownMenuItem
            onClick={() => {
              if (memberIsAdmin) {
                onRoleChange(row.member, "user");
                return;
              }

              onConfirm({ action: "make-admin", user: row.member });
            }}
            disabled={row.isSelf}
          >
            <UserCogIcon />
            Make {memberIsAdmin ? "user" : "admin"}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onClick={() => onQuotaChange(row.member)}
          disabled={!row.storage}
        >
          <HardDriveIcon />
          Change storage quota
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onResetPassword(row.member)}>
          <KeyRoundIcon />
          Reset password
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => onConfirm({ action: "revoke", user: row.member })}
          disabled={row.isSelf}
        >
          <UserMinusIcon />
          Revoke sessions
        </DropdownMenuItem>
        {!row.isRoot ? (
          <DropdownMenuItem
            variant="destructive"
            onClick={() => onConfirm({ action: "remove", user: row.member })}
            disabled={row.isSelf}
          >
            <UserMinusIcon />
            Remove access
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const columnHelper = createColumnHelper<DataTableFeatures, UserTableRow>();

export function createUserColumns(actions: UserColumnActions) {
  return columnHelper.columns([
    createDataTableSelectColumn(columnHelper, {
      label: "Select all users on this page",
      getRowLabel: (row) => row.member.name,
    }),
    columnHelper.accessor(
      (row) =>
        [row.member.name, row.member.email, row.member.username]
          .filter(Boolean)
          .join(" "),
      {
        id: "member",
        filterFn: "includesString",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Member" />
        ),
        cell: ({ row }) => {
          const memberUser = parseUser(row.original.member);

          return (
            <div className="flex items-center gap-2">
              <UserAvatar
                name={memberUser.name}
                image={memberUser.image}
                initials={memberUser.initials}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">
                    {memberUser.displayUsername ?? memberUser.name}
                  </span>
                  {row.original.isRoot ? (
                    <Badge variant="default">Root</Badge>
                  ) : null}
                  {row.original.isSelf ? (
                    <Badge variant="outline">You</Badge>
                  ) : null}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {memberUser.email}
                </div>
              </div>
            </div>
          );
        },
        meta: {
          label: "Member",
          headerClassName: "pl-4",
          cellClassName: "max-w-0 pl-4",
        },
      },
    ),
    columnHelper.accessor((row) => roleLabel(parseUser(row.member).role), {
      id: "role",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Role" />
      ),
      cell: ({ row }) => {
        const memberUser = parseUser(row.original.member);

        return (
          <Badge variant={memberUser.isAdmin ? "secondary" : "outline"}>
            {memberUser.isAdmin ? <ShieldCheckIcon /> : <UserCogIcon />}
            {roleLabel(memberUser.role)}
          </Badge>
        );
      },
      meta: { label: "Role" },
    }),
    columnHelper.accessor((row) => row.storage?.usedBytes ?? -1, {
      id: "storage",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Storage" />
      ),
      cell: ({ row }) => {
        const storage = row.original.storage;

        if (!storage) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        const overQuota = storage.usedBytes > storage.quotaBytes;

        return (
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
        );
      },
      meta: {
        label: "Storage",
        headerClassName: "hidden md:table-cell",
        cellClassName: "hidden md:table-cell",
      },
    }),
    columnHelper.display({
      id: "status",
      enableSorting: false,
      header: "Status",
      cell: () => (
        <Badge variant="outline">
          <CircleCheckIcon />
          Active
        </Badge>
      ),
      meta: {
        label: "Status",
        headerClassName: "hidden sm:table-cell",
        cellClassName: "hidden sm:table-cell",
      },
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <UserRowActions row={row.original} {...actions} />,
      meta: { headerClassName: "w-10 pr-4", cellClassName: "w-10 pr-4" },
    }),
  ]);
}
