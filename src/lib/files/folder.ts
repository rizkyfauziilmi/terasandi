export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FolderWithCount = FolderRecord & {
  fileCount: number;
};

export type FolderCrumb = {
  id: string;
  name: string;
};

export type FolderArchiveFolder = {
  id: string;
  name: string;
  parentId: string | null;
  updatedAt: Date;
};

export type FolderArchiveFile = {
  id: string;
  folderId: string;
  name: string;
  storageKey: string;
  updatedAt: Date;
};

export function serializeFolder(row: {
  id: string;
  name: string;
  parentId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): FolderRecord {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
