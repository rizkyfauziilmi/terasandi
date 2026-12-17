import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isAdmin } from "@/lib/auth/is-admin";
import { requireUser } from "@/lib/auth/session";
import { getServerStorageOverview } from "@/lib/queries/storage";
import { DashboardSkeleton, DashboardView } from "./_components/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard · Terasandi",
};

async function DashboardContent() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  if (!isAdmin(user.role)) {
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
