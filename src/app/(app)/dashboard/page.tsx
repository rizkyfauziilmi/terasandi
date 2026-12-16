import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isAdmin } from "@/lib/auth/is-admin";
import { auth } from "@/lib/auth/server";
import { getServerStorageOverview } from "@/lib/queries/storage";
import { DashboardSkeleton, DashboardView } from "./_components/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard · Terasandi",
};

async function DashboardContent() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  if (!isAdmin(session.user.role)) {
    redirect("/");
  }

  const storage = await getServerStorageOverview();

  return <DashboardView storage={storage} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
