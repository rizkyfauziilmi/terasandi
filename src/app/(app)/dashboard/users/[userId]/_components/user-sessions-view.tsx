"use client";

import {
  ArrowLeftIcon,
  BanIcon,
  CalendarClockIcon,
  CircleCheckIcon,
  ClockIcon,
  KeyRoundIcon,
  LogInIcon,
  MapPinIcon,
  MonitorSmartphoneIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserRoundPenIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";

import { PageHeader } from "@/components/page-header";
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { UserAvatar } from "@/components/user-avatar";
import { isAdmin } from "@/lib/auth/is-admin";
import type {
  AdminSessionRecord,
  AdminUserSessions,
} from "@/lib/queries/sessions";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import { getInitials } from "@/lib/user/initials";
import { parseUserAgent } from "@/lib/user/user-agent";
import { isUserBanned } from "@/app/(app)/dashboard/_components/user-types";
import { revokeAllUserSessions, revokeUserSession } from "../actions";
import { SessionLogos } from "./session-logos";

const TOAST_ID = "user-sessions";

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string) {
  return DATE_TIME_FORMAT.format(new Date(value));
}

function formatRelative(value: string) {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

function roleLabel(role?: string | null) {
  if (!role) {
    return "User";
  }

  return role
    .split(",")
    .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
    .join(", ");
}

type ConfirmTarget =
  { kind: "all" } | { kind: "session"; session: AdminSessionRecord } | null;

type UserSessionsViewProps = {
  user: AdminUserSessions["user"];
  sessions: AdminSessionRecord[];
  currentSessionId: string | null;
  isSelf: boolean;
};

export function UserSessionsView({
  user,
  sessions,
  currentSessionId,
  isSelf,
}: UserSessionsViewProps) {
  const router = useRouter();
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [pending, setPending] = useState(false);

  const banned = isUserBanned(user);
  const memberIsAdmin = isAdmin(user.role);

  async function handleConfirm() {
    const target = confirmTarget;

    if (!target || pending) {
      return;
    }

    setPending(true);
    const result =
      target.kind === "all"
        ? await revokeAllUserSessions({ userId: user.id })
        : await revokeUserSession({
            userId: user.id,
            sessionId: target.session.id,
          });
    setPending(false);
    setConfirmTarget(null);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    if (target.kind === "all") {
      notifySuccess(`All sessions revoked for ${user.name}.`, TOAST_ID);
    } else {
      const parsed = parseUserAgent(target.session.userAgent);
      notifySuccess(`Session revoked for ${parsed.label}.`, TOAST_ID);
    }

    router.refresh();
  }

  const confirmTitle =
    confirmTarget?.kind === "all" ? "Revoke all sessions?" : "Revoke session?";
  const confirmDescription =
    confirmTarget?.kind === "all"
      ? `All active sessions for ${user.name} will be signed out. They will need to sign in again.`
      : confirmTarget
        ? `This will sign out ${parseUserAgent(confirmTarget.session.userAgent).label}${
            confirmTarget.session.ipAddress
              ? ` at ${confirmTarget.session.ipAddress}`
              : ""
          }.`
        : "";
  const confirmLabel =
    confirmTarget?.kind === "all" ? "Revoke all sessions" : "Revoke session";

  return (
    <>
      <PageHeader
        icon={MonitorSmartphoneIcon}
        title="Sessions"
        description={`Active sessions for ${user.name}.`}
        actions={
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            <ArrowLeftIcon />
            Back to dashboard
          </Button>
        }
      />

      <Card size="sm">
        <CardContent className="flex flex-wrap items-center gap-3">
          <UserAvatar
            name={user.name}
            image={user.image}
            initials={getInitials(user.name)}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-medium">
                {user.displayUsername ?? user.name}
              </span>
              <Badge variant={memberIsAdmin ? "secondary" : "outline"}>
                {memberIsAdmin ? <ShieldCheckIcon /> : <UserCogIcon />}
                {roleLabel(user.role)}
              </Badge>
              {banned ? (
                <Badge variant="destructive">
                  <BanIcon />
                  Banned
                </Badge>
              ) : (
                <Badge variant="outline">
                  <CircleCheckIcon />
                  Active
                </Badge>
              )}
              {isSelf ? <Badge variant="outline">You</Badge> : null}
            </div>
            <p className="truncate text-sm text-muted-foreground">
              {user.email}
            </p>
            {banned && user.banReason ? (
              <p className="text-xs text-muted-foreground">
                Ban reason: {user.banReason}
                {user.banExpires
                  ? ` · ends ${formatDateTime(user.banExpires)}`
                  : " · permanent"}
              </p>
            ) : null}
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <p>Joined {formatDateTime(user.createdAt)}</p>
            <p>
              {sessions.length} active{" "}
              {sessions.length === 1 ? "session" : "sessions"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>
            Devices currently signed in to this account. Revoking a session
            signs that device out immediately.
          </CardDescription>
          <CardAction>
            <Button
              variant="destructive"
              size="sm"
              disabled={sessions.length === 0 || isSelf || pending}
              onClick={() => setConfirmTarget({ kind: "all" })}
            >
              <BanIcon />
              Revoke all
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MonitorSmartphoneIcon />
                </EmptyMedia>
                <EmptyTitle>No active sessions</EmptyTitle>
                <EmptyDescription>
                  {user.name} is not signed in on any device.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ItemGroup className="gap-3">
              {sessions.map((session) => {
                const parsed = parseUserAgent(session.userAgent);
                const isCurrent = session.id === currentSessionId;

                return (
                  <Item
                    key={session.id}
                    variant="outline"
                    className="items-start"
                  >
                    <ItemMedia
                      variant="icon"
                      className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted/60 ring-1 ring-border"
                    >
                      <SessionLogos
                        browser={parsed.browser}
                        os={parsed.os}
                        device={parsed.device}
                      />
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle className="flex-wrap">
                        {parsed.label}
                        {isCurrent ? (
                          <Badge variant="default">Current session</Badge>
                        ) : null}
                        {session.impersonatedBy ? (
                          <Badge variant="secondary">
                            <UserRoundPenIcon />
                            Impersonation
                          </Badge>
                        ) : null}
                      </ItemTitle>
                      <dl className="mt-1 flex flex-col gap-1.5 text-xs">
                        <div className="flex items-start gap-2">
                          <dt className="flex w-24 shrink-0 items-center gap-1.5 text-muted-foreground">
                            <MapPinIcon className="size-3.5 shrink-0" />
                            IP address
                          </dt>
                          <dd className="min-w-0 font-medium break-all">
                            {session.ipAddress ?? "Unknown"}
                          </dd>
                        </div>
                        <div className="flex items-start gap-2">
                          <dt className="flex w-24 shrink-0 items-center gap-1.5 text-muted-foreground">
                            <LogInIcon className="size-3.5 shrink-0" />
                            Signed in
                          </dt>
                          <dd className="min-w-0">
                            {formatRelative(session.createdAt)}
                            <span className="text-muted-foreground">
                              {" "}
                              ({formatDateTime(session.createdAt)})
                            </span>
                          </dd>
                        </div>
                        <div className="flex items-start gap-2">
                          <dt className="flex w-24 shrink-0 items-center gap-1.5 text-muted-foreground">
                            <ClockIcon className="size-3.5 shrink-0" />
                            Last active
                          </dt>
                          <dd className="min-w-0">
                            {formatRelative(session.updatedAt)}
                            <span className="text-muted-foreground">
                              {" "}
                              ({formatDateTime(session.updatedAt)})
                            </span>
                          </dd>
                        </div>
                        <div className="flex items-start gap-2">
                          <dt className="flex w-24 shrink-0 items-center gap-1.5 text-muted-foreground">
                            <CalendarClockIcon className="size-3.5 shrink-0" />
                            Expires
                          </dt>
                          <dd className="min-w-0">
                            {formatRelative(session.expiresAt)}
                            <span className="text-muted-foreground">
                              {" "}
                              ({formatDateTime(session.expiresAt)})
                            </span>
                          </dd>
                        </div>
                        <div className="flex items-start gap-2">
                          <dt className="flex w-24 shrink-0 items-center gap-1.5 text-muted-foreground">
                            <MonitorSmartphoneIcon className="size-3.5 shrink-0" />
                            User agent
                          </dt>
                          <dd className="min-w-0 break-all text-muted-foreground">
                            {session.userAgent ?? "Unknown"}
                          </dd>
                        </div>
                      </dl>
                    </ItemContent>
                    <ItemActions className="w-full sm:w-auto">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={isCurrent || pending}
                        onClick={() =>
                          setConfirmTarget({ kind: "session", session })
                        }
                      >
                        <KeyRoundIcon />
                        Revoke
                      </Button>
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setConfirmTarget(null);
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
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => void handleConfirm()}
            >
              {pending ? "Revoking..." : confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
