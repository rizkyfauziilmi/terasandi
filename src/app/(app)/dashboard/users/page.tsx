import type { Metadata } from "next";
import { UsersIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { isAdmin } from "@/lib/auth/is-admin";
import { requireUser } from "@/lib/auth/session";
import { listUserStorage } from "@/lib/queries/storage";
import { listManagedUsers } from "@/lib/queries/user";
import {
  UserManagement,
  UserManagementSkeleton,
} from "../_components/user-management";

export const metadata: Metadata = {
  title: "Users · Terasandi",
};

async function UsersContent() {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  if (!isAdmin(user.role)) {
    redirect("/");
  }

  const [users, userStorage] = await Promise.all([
    listManagedUsers(),
    listUserStorage(),
  ]);

  return (
    <>
      <PageHeader
        icon={UsersIcon}
        title="Users"
        description="Create, manage, and review access for every account."
      />

      <UserManagement initialUsers={users} initialStorage={userStorage} />
    </>
  );
}

function UsersSkeleton() {
  return (
    <>
      <Skeleton className="h-11 w-48 rounded-xl" />
      <UserManagementSkeleton />
    </>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<UsersSkeleton />}>
      <UsersContent />
    </Suspense>
  );
}
