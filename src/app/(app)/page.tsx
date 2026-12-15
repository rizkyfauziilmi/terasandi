import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { db } from "@/db";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { FILE_MAX_SIZE_MB, serializeFile } from "@/lib/files";

import {
  DriveBrowser,
  DriveBrowserSkeleton,
} from "./_components/drive-browser";

export const metadata: Metadata = {
  title: "My drive · Terasandi",
};

async function DriveFiles() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  const rows = await db
    .select({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      shareToken: file.shareToken,
      shareExpiresAt: file.shareExpiresAt,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
    })
    .from(file)
    .where(eq(file.userId, session.user.id))
    .orderBy(desc(file.createdAt));

  const files = rows.map(serializeFile);

  return <DriveBrowser files={files} maxFileSizeMb={FILE_MAX_SIZE_MB} />;
}

export default function Home() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <DriveFiles />
    </Suspense>
  );
}
