import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { isAdmin } from "@/lib/auth/is-admin";
import { auth } from "@/lib/auth/server";
import { getUserSessionsForAdmin } from "@/lib/queries/sessions";
import { UserSessionsView } from "./_components/user-sessions-view";

export const metadata: Metadata = {
  title: "User sessions · Terasandi",
};

export const instant = false;

async function UserSessionsContent({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const current = await auth.api.getSession({ headers: await headers() });

  if (!current) {
    redirect("/login");
  }

  if (!isAdmin(current.user.role)) {
    redirect("/");
  }

  const { userId } = await params;
  const data = await getUserSessionsForAdmin(userId);

  if (!data) {
    notFound();
  }

  return (
    <UserSessionsView
      user={data.user}
      sessions={data.sessions}
      currentSessionId={current.session.id}
      isSelf={current.user.id === userId}
    />
  );
}

function UserSessionsSkeleton() {
  return (
    <>
      <Skeleton className="h-11 w-56 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </>
  );
}

export default function UserSessionsPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  return (
    <Suspense fallback={<UserSessionsSkeleton />}>
      <UserSessionsContent params={params} />
    </Suspense>
  );
}
