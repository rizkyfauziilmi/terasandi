import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { requireUser } from "@/lib/auth/session";
import { UUID_PATTERN } from "@/lib/files/folder";
import { listFiles } from "@/lib/queries/file";
import {
  getActiveFolder,
  getFolderBreadcrumbs,
  listFolderTree,
  listFolders,
} from "@/lib/queries/folder";
import { getStoredAppSettings } from "@/lib/settings/app-settings";
import { getUserUploadConcurrency } from "@/lib/settings/user-settings";

import {
  DriveBrowser,
  DriveBrowserSkeleton,
} from "./_components/drive-browser";

export const metadata: Metadata = {
  title: "My drive · Terasandi",
};

type HomeProps = {
  searchParams: Promise<{ folder?: string | string[] }>;
};

async function DriveFiles({ searchParams }: HomeProps) {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const query = await searchParams;
  const requested = Array.isArray(query.folder)
    ? query.folder[0]
    : query.folder;
  let folderId: string | null = null;

  if (requested !== undefined && requested !== "") {
    if (!UUID_PATTERN.test(requested)) {
      notFound();
    }

    folderId = requested;
  }

  const currentFolder = folderId
    ? await getActiveFolder(folderId, user.id)
    : null;

  if (folderId && !currentFolder) {
    notFound();
  }

  const [
    folders,
    files,
    allFolders,
    breadcrumbs,
    { maxUploadSizeBytes },
    uploadConcurrency,
  ] = await Promise.all([
    listFolders(user.id, folderId),
    listFiles(user.id, folderId),
    listFolderTree(user.id),
    folderId ? getFolderBreadcrumbs(user.id, folderId) : [],
    getStoredAppSettings(),
    getUserUploadConcurrency(user.id),
  ]);

  return (
    <DriveBrowser
      key={folderId ?? "root"}
      folders={folders}
      files={files}
      allFolders={allFolders}
      currentFolder={currentFolder}
      breadcrumbs={breadcrumbs}
      maxFileSizeBytes={maxUploadSizeBytes}
      uploadConcurrency={uploadConcurrency}
    />
  );
}

export default function Home({ searchParams }: HomeProps) {
  return (
    <Suspense fallback={<DriveBrowserSkeleton />}>
      <DriveFiles searchParams={searchParams} />
    </Suspense>
  );
}
