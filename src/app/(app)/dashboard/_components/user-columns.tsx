"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BanIcon,
  CircleCheckIcon,
  HardDriveIcon,
  KeyRoundIcon,
  MonitorSmartphoneIcon,
  MoreHorizontalIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UserCogIcon,
  UserMinusIcon,
  UserRoundPenIcon,
} from "lucide-react";
import Link from "next/link";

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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatBytes } from "@/lib/files/record";
import type { UserStorageSummary } from "@/lib/queries/storage";
import { parseUser } from "@/lib/user/profile";
import {
  isUserBanned,
  type ConfirmAction,
  type ManagedUser,
  type UserRole,
} from "./user-types";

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
  onBan: (member: ManagedUser) => void;
  onImpersonate: (member: ManagedUser) => void;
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
  onBan,
  onImpersonate,
  onConfirm,
}: UserColumnActions & { row: UserTableRow }) {
  const memberUser = parseUser(row.member);
  const memberIsAdmin = memberUser.isAdmin;
  const memberIsBanned = isUserBanned(row.member);
  const canImpersonate =
    !row.isSelf && !row.isRoot && !memberIsAdmin && !memberIsBanned;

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
        {canImpersonate ? (
          <DropdownMenuItem onClick={() => onImpersonate(row.member)}>
            <UserRoundPenIcon />
            Impersonate
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          render={<Link href={`/dashboard/users/${row.member.id}`} />}
        >
          <MonitorSmartphoneIcon />
          View sessions
        </DropdownMenuItem>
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
        {!row.isRoot && !row.isSelf ? (
          memberIsBanned ? (
            <DropdownMenuItem
              onClick={() => onConfirm({ action: "unban", user: row.member })}
            >
              <UserCheckIcon />
              Unban user
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onBan(row.member)}
            >
              <BanIcon />
              Ban user
            </DropdownMenuItem>
          )
        ) : null}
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
    columnHelper.accessor((row) => isUserBanned(row.member), {
      id: "status",
      enableSorting: false,
      header: "Status",
      cell: ({ row }) => {
        const member = row.original.member;

        if (!isUserBanned(member)) {
          return (
            <Badge variant="outline">
              <CircleCheckIcon />
              Active
            </Badge>
          );
        }

        const expiresAt = member.banExpires
          ? new Date(member.banExpires)
          : null;
        const detail = [
          member.banReason || "No reason given",
          expiresAt ? `Ends ${expiresAt.toLocaleString()}` : "Permanent",
        ].join(" · ");

        return (
          <Tooltip>
            <TooltipTrigger render={<Badge variant="destructive" />}>
              <BanIcon />
              Banned
            </TooltipTrigger>
            <TooltipContent>{detail}</TooltipContent>
          </Tooltip>
        );
      },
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
