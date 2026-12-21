import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isAdmin } from "@/lib/auth/is-admin";
import { requireUser } from "@/lib/auth/session";
import {
  getServerStorageOverview,
  listUserStorage,
} from "@/lib/queries/storage";
import { listManagedUsers } from "@/lib/queries/user";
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

  const [storage, users, userStorage] = await Promise.all([
    getServerStorageOverview(),
    listManagedUsers(),
    listUserStorage(),
  ]);

  return (
    <DashboardView storage={storage} users={users} userStorage={userStorage} />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
