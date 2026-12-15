import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { db } from "@/db";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import { serializeFile } from "@/lib/files";

import { DriveBrowserSkeleton } from "../_components/drive-browser";
import { SharedLinks } from "./_components/shared-links";

export const metadata: Metadata = {
  title: "Shared · Terasandi",
};

async function SharedFiles() {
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
    .where(and(eq(file.userId, session.user.id), isNotNull(file.shareToken)))
    .orderBy(desc(file.createdAt));

  return <SharedLinks files={rows.map(serializeFile)} />;
}

export default function SharedPage() {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <SharedFiles />
    </Suspense>
  );
}
