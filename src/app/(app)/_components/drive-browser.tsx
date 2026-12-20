"use client";

import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  FolderIcon,
  FolderInputIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  LightbulbIcon,
  SearchIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState, type DragEvent } from "react";
import type {
  ColumnFiltersState,
  Row,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { cn } from "cn";

import { FileTypeIcon } from "@/components/file-icon";
import {
  DataTable,
  DataTableEmptyState,
  DataTableNoResults,
  DataTablePagination,
  DataTableToolbar,
  useDataTable,
  type DataTableFeatures,
  type DataTableRowProps,
} from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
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
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { TableRow } from "@/components/ui/table";
import {
  createFolder,
  moveItems,
  renameFile,
  renameFolder,
  setStarred,
  trashFiles,
  trashFolders,
} from "@/app/(app)/actions";
import {
  type FolderCrumb,
  type FolderRecord,
  type FolderWithCount,
} from "@/lib/files/folder";
import { canMoveToFolder } from "@/lib/files/move-destination";
import { FILE_TOAST_ID, type FileRecord } from "@/lib/files/record";
import {
  readUploadEntriesFromDataTransfer,
  type UploadEntry,
} from "@/lib/files/upload-entries";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import { UploadDialog } from "./upload-dialog";
import { useFileDrop } from "./use-file-drop";
import { ShareDialog } from "./share-dialog";
import { MoveToTrashDialog } from "./move-to-trash-dialog";
import { createDriveFileColumns } from "./drive-columns";
import { driveItemTarget, type DriveItem } from "./drive-item";
import { FolderBreadcrumb } from "./folder-breadcrumb";
import { folderDroppableId, parseFolderDroppableId } from "./folder-drop";
import { MoveItemDialog } from "./move-item-dialog";
import { NewFolderDialog } from "./new-folder-dialog";
import { RenameItemDialog } from "./rename-item-dialog";

function DriveHeader({
  folder,
  onUpload,
}: {
  folder: FolderRecord | null;
  onUpload: () => void;
}) {
  return (
    <PageHeader
      icon={folder ? FolderIcon : FolderOpenIcon}
      title={folder?.name ?? "My drive"}
      description={
        folder
          ? "Files in this folder. Drag files or folders here to upload, or drag items onto a folder to move them."
          : "Drag files or folders anywhere on this page to upload, or drag items onto a folder to move them."
      }
      actions={
        <>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/search" />}
          >
            <SearchIcon data-icon="inline-start" />
            Search all
          </Button>
          <Button
            onClick={onUpload}
            aria-label="Upload files"
            data-tour="upload"
          >
            <UploadIcon data-icon="inline-start" />
            Upload
          </Button>
        </>
      }
    />
  );
}

export function DriveBrowserSkeleton() {
  return (
    <>
      <Skeleton className="h-9 w-48" />
      <Card>
        <CardContent className="flex flex-col gap-2 px-4 pt-1 pb-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardContent>
      </Card>
    </>
  );
}

function rowId(item: DriveItem) {
  return `${item.kind}:${item.record.id}`;
}

function sortValue(item: DriveItem, columnId: string) {
  switch (columnId) {
    case "name":
      return item.record.name;
    case "updatedAt":
      return new Date(item.record.updatedAt).getTime();
    case "size":
      return item.kind === "file" ? item.record.size : item.record.fileCount;
    default:
      return 0;
  }
}

function compareItems(a: DriveItem, b: DriveItem, columnId: string) {
  const aValue = sortValue(a, columnId);
  const bValue = sortValue(b, columnId);

  if (typeof aValue === "string" && typeof bValue === "string") {
    return aValue.localeCompare(bValue, undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  return Number(aValue) - Number(bValue);
}

const collisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);

  if (pointerCollisions.length > 0) return pointerCollisions;

  return rectIntersection(args);
};

function DriveDragPreview({ items }: { items: DriveItem[] }) {
  const first = items[0];

  return (
    <div className="flex max-w-64 items-center gap-2 rounded-lg border-2 border-primary bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-xl ring-2 ring-primary/20">
      {items.length === 1 ? (
        first.kind === "folder" ? (
          <FolderIcon className="size-4 shrink-0 text-primary" />
        ) : (
          <FileTypeIcon
            mimeType={first.record.mimeType}
            className="size-4 shrink-0 text-primary"
          />
        )
      ) : (
        <FolderInputIcon className="size-4 shrink-0 text-primary" />
      )}
      <span className="max-w-52 truncate">
        {items.length === 1 ? first.record.name : `${items.length} items`}
      </span>
    </div>
  );
}

function DriveTableRow({
  row,
  className,
  rowProps,
  children,
  item,
  dragging,
}: DataTableRowProps<DriveItem> & {
  item: DriveItem;
  dragging: boolean;
}) {
  const { listeners, setNodeRef: setDragRef } = useDraggable({
    id: rowId(item),
    data: { item },
  });
  const isFolder = item.kind === "folder";
  const { setNodeRef: setDropRef } = useDroppable({
    id: isFolder
      ? folderDroppableId(item.record.id)
      : `no-drop:${item.record.id}`,
    disabled: !isFolder,
  });

  function setRowNode(node: HTMLTableRowElement | null) {
    setDragRef(node);
    if (isFolder) setDropRef(node);
  }

  return (
    <TableRow
      {...rowProps}
      ref={setRowNode}
      {...listeners}
      className={cn(className, dragging && "opacity-50")}
      data-state={row.getIsSelected() ? "selected" : undefined}
    >
      {children}
    </TableRow>
  );
}

type UploadTarget = {
  folderId: string | null;
  folderName: string | null;
};

type DropTarget = {
  kind: "files" | "items";
  folderId: string | null;
};

function DragUploadTip() {
  return (
    <Item variant="muted" size="xs" className="text-left">
      <ItemMedia variant="icon">
        <LightbulbIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Tip: drag and drop</ItemTitle>
        <ItemDescription>
          Drop files or folders anywhere on this page to upload them.
        </ItemDescription>
      </ItemContent>
    </Item>
  );
}

export function DriveBrowser({
  folders,
  files,
  allFolders,
  currentFolder,
  breadcrumbs,
  maxFileSizeBytes,
  uploadConcurrency,
}: {
  folders: FolderWithCount[];
  files: FileRecord[];
  allFolders: FolderRecord[];
  currentFolder: FolderRecord | null;
  breadcrumbs: FolderCrumb[];
  maxFileSizeBytes: number;
  uploadConcurrency: number;
}) {
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<UploadTarget>({
    folderId: currentFolder?.id ?? null,
    folderName: currentFolder?.name ?? null,
  });
  const [droppedFiles, setDroppedFiles] = useState<UploadEntry[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [renameTarget, setRenameTarget] = useState<DriveItem | null>(null);
  const [shareTarget, setShareTarget] = useState<FileRecord | null>(null);
  const [moveTargets, setMoveTargets] = useState<DriveItem[] | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<DriveItem[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [draggedItems, setDraggedItems] = useState<DriveItem[] | null>(null);
  const draggedItemsRef = useRef<DriveItem[] | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const moveInFlightRef = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const items = useMemo<DriveItem[]>(() => {
    const folderItems: DriveItem[] = folders.map((record) => ({
      kind: "folder",
      record,
    }));
    const fileItems: DriveItem[] = files.map((record) => ({
      kind: "file",
      record,
    }));
    const active = sorting[0];

    if (active) {
      const direction = active.desc ? -1 : 1;
      const compare = (a: DriveItem, b: DriveItem) =>
        direction * compareItems(a, b, active.id);

      folderItems.sort(compare);
      fileItems.sort(compare);
    }

    return [...folderItems, ...fileItems];
  }, [folders, files, sorting]);

  function defaultUploadTarget(): UploadTarget {
    return {
      folderId: currentFolder?.id ?? null,
      folderName: currentFolder?.name ?? null,
    };
  }

  function openUpload(target?: UploadTarget, files?: UploadEntry[]) {
    setUploadTarget(target ?? defaultUploadTarget());
    if (files) setDroppedFiles(files);
    setUploadOpen(true);
  }

  // Dialog is portaled, but React events still bubble to this container, so
  // the page drop target stays off while the dialog handles its own drops.
  const drop = useFileDrop(
    (dropped) => {
      openUpload(undefined, dropped);
    },
    { enabled: !uploadOpen },
  );

  function handleUploadOpenChange(next: boolean) {
    setUploadOpen(next);
    if (!next) {
      setDroppedFiles([]);
      setUploadTarget(defaultUploadTarget());
    }
  }

  function setDragged(items: DriveItem[] | null) {
    draggedItemsRef.current = items;
    setDraggedItems(items);
  }

  function clearDrag() {
    setDragged(null);
    setDropTarget(null);
  }

  function canMoveTo(targetFolderId: string | null) {
    const targets = draggedItemsRef.current;

    if (!targets?.length) return false;

    return canMoveToFolder(
      allFolders,
      targets
        .filter((item) => item.kind === "folder")
        .map((item) => item.record.id),
      targetFolderId,
      currentFolder?.id ?? null,
    );
  }

  function dragHasFiles(event: DragEvent<HTMLElement>) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

  function handleDropTargetDragOver<T extends HTMLElement>(
    event: DragEvent<T>,
    targetFolderId: string | null,
  ) {
    if (!dragHasFiles(event)) return;

    event.stopPropagation();
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";

    setDropTarget((current) =>
      current && current.kind === "files" && current.folderId === targetFolderId
        ? current
        : { kind: "files", folderId: targetFolderId },
    );
  }

  function handleDropTargetDragLeave<T extends HTMLElement>(
    event: DragEvent<T>,
    targetFolderId: string | null,
  ) {
    event.stopPropagation();

    const next = event.relatedTarget as Node | null;

    if (next && event.currentTarget.contains(next)) return;

    setDropTarget((current) =>
      current && current.kind === "files" && current.folderId === targetFolderId
        ? null
        : current,
    );
  }

  async function handleDropTargetDrop<T extends HTMLElement>(
    event: DragEvent<T>,
    targetFolderId: string | null,
  ) {
    if (!dragHasFiles(event)) return;

    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    drop.reset();

    const uploads = await readUploadEntriesFromDataTransfer(event.dataTransfer);

    if (uploads.length === 0) return;

    const target = targetFolderId
      ? allFolders.find((folder) => folder.id === targetFolderId)
      : null;

    openUpload(
      {
        folderId: targetFolderId,
        folderName: target?.name ?? null,
      },
      uploads,
    );
  }

  function getDropTargetProps(folderId: string | null) {
    const isDropTarget =
      dropTarget !== null && dropTarget.folderId === folderId;

    return {
      className: isDropTarget
        ? "rounded-md bg-primary px-1.5 py-0.5 font-medium text-primary-foreground shadow-sm hover:text-primary-foreground"
        : undefined,
      onDragEnter: (event: DragEvent<HTMLElement>) =>
        handleDropTargetDragOver(event, folderId),
      onDragOver: (event: DragEvent<HTMLElement>) =>
        handleDropTargetDragOver(event, folderId),
      onDragLeave: (event: DragEvent<HTMLElement>) =>
        handleDropTargetDragLeave(event, folderId),
      onDrop: (event: DragEvent<HTMLElement>) =>
        void handleDropTargetDrop(event, folderId),
    };
  }

  function handleItemDragStart(event: DragStartEvent) {
    const item = event.active.data.current?.item as DriveItem | undefined;

    if (!item) return;

    const targets =
      rowSelection[rowId(item)] && selectedItems.length > 0
        ? selectedItems
        : [item];

    if (!targets.length) return;

    setDragged(targets);
    setDropTarget(null);
  }

  function handleItemDragOver(event: DragOverEvent) {
    const targetFolderId = event.over
      ? parseFolderDroppableId(String(event.over.id))
      : undefined;

    if (targetFolderId === undefined || !canMoveTo(targetFolderId)) {
      setDropTarget((current) => (current?.kind === "items" ? null : current));
      return;
    }

    setDropTarget((current) =>
      current && current.kind === "items" && current.folderId === targetFolderId
        ? current
        : { kind: "items", folderId: targetFolderId },
    );
  }

  function handleItemDragEnd(event: DragEndEvent) {
    const targets = draggedItemsRef.current;
    const targetFolderId = event.over
      ? parseFolderDroppableId(String(event.over.id))
      : undefined;
    const valid = targetFolderId !== undefined && canMoveTo(targetFolderId);

    clearDrag();

    if (!valid || targetFolderId === undefined || !targets?.length) return;

    void performMove(targets, targetFolderId);
  }

  const query = String(
    columnFilters.find((filter) => filter.id === "name")?.value ?? "",
  );

  function handleQueryChange(value: string) {
    setColumnFilters(value ? [{ id: "name", value }] : []);
  }

  const removeFromSelection = useCallback((removed: DriveItem[]) => {
    setRowSelection((current) => {
      const next = { ...current };

      for (const item of removed) {
        delete next[rowId(item)];
      }

      return next;
    });
  }, []);

  const toggleStar = useCallback(async (file: FileRecord, starred: boolean) => {
    const result = await setStarred(file.id, starred).catch(() => ({
      error: "Could not update starred.",
    }));

    if (result.error) {
      notifyError(result.error, FILE_TOAST_ID);
      return;
    }

    notifySuccess(
      starred ? "Added to starred." : "Removed from starred.",
      FILE_TOAST_ID,
    );
  }, []);

  const handleRename = useCallback((item: DriveItem) => {
    setRenameTarget(item);
  }, []);

  const handleShare = useCallback((file: FileRecord) => {
    setShareTarget(file);
  }, []);

  const handleMove = useCallback((item: DriveItem) => {
    setMoveTargets([item]);
  }, []);

  const handleDelete = useCallback((item: DriveItem) => {
    setDeleteTargets([item]);
  }, []);

  const columns = useMemo(
    () =>
      createDriveFileColumns({
        onRename: handleRename,
        onShare: handleShare,
        onStar: toggleStar,
        onMove: handleMove,
        onDelete: handleDelete,
      }),
    [handleRename, handleShare, toggleStar, handleMove, handleDelete],
  );

  const table = useDataTable({
    data: items,
    columns,
    getRowId: rowId,
    manualSorting: true,
    state: { columnFilters, rowSelection, sorting },
    onColumnFiltersChange: setColumnFilters,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const selectedItems = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original);
  const totalItems = folders.length + files.length;

  async function confirmRename(name: string) {
    if (!renameTarget || isRenaming) return;

    setIsRenaming(true);

    try {
      if (renameTarget.kind === "folder") {
        const result = await renameFolder(renameTarget.record.id, name);

        if (result.error || !result.folder) {
          throw new Error(result.error ?? "Could not rename folder.");
        }
      } else {
        const result = await renameFile(renameTarget.record.id, name);

        if (result.error || !result.file) {
          throw new Error(result.error ?? "Could not rename file.");
        }
      }

      setRenameTarget(null);
      notifySuccess(
        renameTarget.kind === "folder" ? "Folder renamed." : "File renamed.",
        FILE_TOAST_ID,
      );
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not rename item.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsRenaming(false);
    }
  }

  async function confirmCreateFolder(name: string) {
    if (isCreating) return;

    setIsCreating(true);

    try {
      const result = await createFolder(currentFolder?.id ?? null, name).catch(
        () => ({ error: "Could not create folder.", folder: undefined }),
      );

      if (result.error || !result.folder) {
        throw new Error(result.error ?? "Could not create folder.");
      }

      setNewFolderOpen(false);
      notifySuccess("Folder created.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not create folder.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsCreating(false);
    }
  }

  async function performMove(
    targets: DriveItem[],
    targetFolderId: string | null,
  ) {
    if (moveInFlightRef.current) return false;

    moveInFlightRef.current = true;

    try {
      const fileIds = targets
        .filter((item) => item.kind === "file")
        .map((item) => item.record.id);
      const folderIds = targets
        .filter((item) => item.kind === "folder")
        .map((item) => item.record.id);
      const result = await moveItems({
        fileIds,
        folderIds,
        targetFolderId,
      }).catch(() => ({
        error: "Could not move items.",
        movedFileIds: [],
        movedFolderIds: [],
      }));
      const movedFileIds = new Set(result.movedFileIds ?? []);
      const movedFolderIds = new Set(result.movedFolderIds ?? []);
      const moved = targets.filter((item) =>
        item.kind === "file"
          ? movedFileIds.has(item.record.id)
          : movedFolderIds.has(item.record.id),
      );

      if (result.error || moved.length === 0) {
        notifyError(result.error ?? "Could not move items.", FILE_TOAST_ID);
        return false;
      }

      removeFromSelection(moved);
      notifySuccess(
        moved.length === 1 ? "Item moved." : `${moved.length} items moved.`,
        FILE_TOAST_ID,
      );
      return true;
    } finally {
      moveInFlightRef.current = false;
    }
  }

  async function confirmMove(targetFolderId: string | null) {
    if (!moveTargets || isMoving) return;

    setIsMoving(true);

    const moved = await performMove(moveTargets, targetFolderId);

    setIsMoving(false);

    if (moved) {
      setMoveTargets(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTargets || isDeleting) return;

    const targets = deleteTargets;
    const fileIds = targets
      .filter((item) => item.kind === "file")
      .map((item) => item.record.id);
    const folderIds = targets
      .filter((item) => item.kind === "folder")
      .map((item) => item.record.id);

    setIsDeleting(true);

    const [fileResult, folderResult] = await Promise.all([
      fileIds.length
        ? trashFiles(fileIds).catch(() => ({
            error: "Could not move file to trash.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
      folderIds.length
        ? trashFolders(folderIds).catch(() => ({
            error: "Could not move folder to trash.",
            ids: [],
          }))
        : Promise.resolve({ ids: [] }),
    ]);
    const trashedIds = new Set([
      ...(fileResult.ids ?? []),
      ...(folderResult.ids ?? []),
    ]);
    const trashed = targets.filter((item) => trashedIds.has(item.record.id));
    const failed = targets.length - trashed.length;

    setIsDeleting(false);
    setDeleteTargets(null);
    removeFromSelection(trashed);

    if (failed > 0) {
      notifyError(
        trashed.length === 0
          ? "No items were moved to trash."
          : `${trashed.length} of ${targets.length} items moved to trash.`,
        FILE_TOAST_ID,
      );
      return;
    }

    notifySuccess(
      trashed.length === 1
        ? trashed[0].kind === "folder"
          ? "Folder moved to trash."
          : "File moved to trash."
        : `${trashed.length} items moved to trash.`,
      FILE_TOAST_ID,
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleItemDragStart}
      onDragOver={handleItemDragOver}
      onDragEnd={handleItemDragEnd}
      onDragCancel={clearDrag}
    >
      <div className="relative flex flex-1 flex-col gap-6" {...drop.handlers}>
        {breadcrumbs.length > 0 ? (
          <FolderBreadcrumb
            crumbs={breadcrumbs}
            getDropProps={getDropTargetProps}
          />
        ) : null}

        <DriveHeader folder={currentFolder} onUpload={() => openUpload()} />

        <Card data-tour="contents">
          <CardHeader className="border-b [.border-b]:pb-4">
            <CardTitle>Contents</CardTitle>
            <CardDescription>
              {folders.length} {folders.length === 1 ? "folder" : "folders"},{" "}
              {files.length} {files.length === 1 ? "file" : "files"} in{" "}
              {currentFolder?.name ?? "My drive"}
            </CardDescription>
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setNewFolderOpen(true)}
              >
                <FolderPlusIcon />
                New folder
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 px-2">
            {totalItems > 0 ? (
              <>
                <DataTableToolbar
                  table={table}
                  searchColumn="name"
                  searchPlaceholder="Search in this folder"
                  toolbarEnd={
                    selectedItems.length > 0 ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setMoveTargets(selectedItems)}
                        >
                          <FolderInputIcon />
                          Move to…
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTargets(selectedItems)}
                        >
                          <Trash2Icon />
                          Move to trash
                        </Button>
                      </>
                    ) : null
                  }
                />

                {filteredCount > 0 ? (
                  <>
                    <DataTable
                      table={table}
                      rowClassName="h-9 cursor-grab select-none active:cursor-grabbing"
                      getRowProps={(row: Row<DataTableFeatures, DriveItem>) => {
                        const item = row.original;

                        if (item.kind !== "folder") return {};

                        const folderDrop = getDropTargetProps(item.record.id);
                        const isFolderDropTarget =
                          dropTarget?.folderId === item.record.id;

                        return {
                          onDragEnter: folderDrop.onDragEnter,
                          onDragOver: folderDrop.onDragOver,
                          onDragLeave: folderDrop.onDragLeave,
                          onDrop: folderDrop.onDrop,
                          className: cn(
                            isFolderDropTarget &&
                              "bg-primary/15 outline-2 -outline-offset-2 outline-primary hover:bg-primary/15 data-[state=selected]:bg-primary/20 [&_a]:text-primary",
                          ),
                        };
                      }}
                      renderRow={({ row, className, rowProps, children }) => {
                        const item = row.original;
                        const dragging =
                          draggedItems?.some(
                            (entry) => rowId(entry) === rowId(item),
                          ) ?? false;

                        return (
                          <DriveTableRow
                            row={row}
                            className={className}
                            rowProps={rowProps}
                            item={item}
                            dragging={dragging}
                          >
                            {children}
                          </DriveTableRow>
                        );
                      }}
                    />
                    <DataTablePagination table={table} itemLabel="item" />
                  </>
                ) : (
                  <DataTableNoResults
                    query={query}
                    onClear={() => handleQueryChange("")}
                    itemLabel="items"
                  />
                )}
              </>
            ) : currentFolder ? (
              <DataTableEmptyState
                icon={<FolderIcon />}
                title="This folder is empty"
                description="Use Upload to add files to this folder. Use New folder to organize it."
              >
                <DragUploadTip />
              </DataTableEmptyState>
            ) : (
              <DataTableEmptyState
                icon={<UploadIcon />}
                title="No files yet"
                description="Use Upload to store your first file in My drive."
              >
                <DragUploadTip />
              </DataTableEmptyState>
            )}
          </CardContent>
        </Card>

        <UploadDialog
          open={uploadOpen}
          onOpenChange={handleUploadOpenChange}
          maxFileSizeBytes={maxFileSizeBytes}
          uploadConcurrency={uploadConcurrency}
          folderId={uploadTarget.folderId}
          folderName={uploadTarget.folderName}
          initialFiles={droppedFiles}
        />

        {drop.isDragging && !dropTarget ? (
          <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/90 text-center shadow-lg ring-4 ring-primary/15 backdrop-blur-sm">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UploadIcon className="size-6" />
            </div>
            <p className="font-medium">Drop files or folders to upload</p>
            <p className="text-sm text-muted-foreground">
              {currentFolder
                ? `Files and folders will be uploaded to “${currentFolder.name}”.`
                : "Review them in the upload dialog before uploading."}
            </p>
          </div>
        ) : null}

        {newFolderOpen ? (
          <NewFolderDialog
            parentName={currentFolder?.name ?? null}
            isCreating={isCreating}
            onOpenChange={(open) => {
              if (!open && !isCreating) setNewFolderOpen(false);
            }}
            onConfirm={confirmCreateFolder}
          />
        ) : null}

        {renameTarget ? (
          <RenameItemDialog
            key={rowId(renameTarget)}
            kind={renameTarget.kind}
            name={renameTarget.record.name}
            isRenaming={isRenaming}
            onOpenChange={(open) => {
              if (!open && !isRenaming) setRenameTarget(null);
            }}
            onConfirm={confirmRename}
          />
        ) : null}

        {shareTarget ? (
          <ShareDialog
            key={shareTarget.id}
            file={shareTarget}
            open
            onOpenChange={(open) => {
              if (!open) setShareTarget(null);
            }}
          />
        ) : null}

        {moveTargets ? (
          <MoveItemDialog
            key={moveTargets.map(rowId).join("|")}
            targets={moveTargets.map(driveItemTarget)}
            folders={allFolders}
            currentFolderId={currentFolder?.id ?? null}
            pending={isMoving}
            onOpenChange={(open) => {
              if (!open && !isMoving) setMoveTargets(null);
            }}
            onConfirm={confirmMove}
          />
        ) : null}

        <MoveToTrashDialog
          targets={deleteTargets ? deleteTargets.map(driveItemTarget) : null}
          pending={isDeleting}
          onOpenChange={(open) => {
            if (!open && !isDeleting) setDeleteTargets(null);
          }}
          onConfirm={confirmDelete}
        />
      </div>
      <DragOverlay dropAnimation={null}>
        {draggedItems?.length ? (
          <DriveDragPreview items={draggedItems} />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
