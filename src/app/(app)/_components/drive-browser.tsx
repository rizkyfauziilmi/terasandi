"use client";

import {
  ArchiveIcon,
  DownloadIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  FolderPlusIcon,
  MoreHorizontalIcon,
  SearchIcon,
  Share2Icon,
  Trash2Icon,
  UploadIcon,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { notifyInfo, notifyWarning } from "@/lib/notify";

type FileKind = "archive" | "image" | "pdf" | "sheet" | "text" | "video";

const FILE_ICONS: Record<FileKind, LucideIcon> = {
  archive: ArchiveIcon,
  image: FileImageIcon,
  pdf: FileTextIcon,
  sheet: FileSpreadsheetIcon,
  text: FileIcon,
  video: FileVideoIcon,
};

type DriveFile = {
  id: string;
  kind: FileKind;
  modified: string;
  name: string;
  size: string;
};

const FILES: DriveFile[] = [
  {
    id: "brand-guide",
    kind: "pdf",
    modified: "Dec 10, 2026",
    name: "Brand guidelines.pdf",
    size: "4.2 MB",
  },
  {
    id: "homepage",
    kind: "image",
    modified: "Dec 9, 2026",
    name: "Homepage mockup.png",
    size: "8.1 MB",
  },
  {
    id: "budget",
    kind: "sheet",
    modified: "Dec 8, 2026",
    name: "Budget 2027.xlsx",
    size: "212 KB",
  },
  {
    id: "offsite",
    kind: "text",
    modified: "Dec 5, 2026",
    name: "Offsite notes.md",
    size: "12 KB",
  },
  {
    id: "assets",
    kind: "archive",
    modified: "Nov 28, 2026",
    name: "site-assets.zip",
    size: "128 MB",
  },
  {
    id: "teaser",
    kind: "video",
    modified: "Nov 21, 2026",
    name: "Launch teaser.mp4",
    size: "64.7 MB",
  },
];

const TOAST_ID = "drive-home";

export function DriveBrowser() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const files = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return FILES;
    return FILES.filter((file) => file.name.toLowerCase().includes(term));
  }, [query]);

  const allSelected = files.length > 0 && selected.length === files.length;
  const someSelected =
    !allSelected && files.some((file) => selected.includes(file.id));

  function toggleAll(checked: boolean) {
    setSelected(checked ? files.map((file) => file.id) : []);
  }

  function toggleFile(id: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((value) => value !== id),
    );
  }

  function notifyNotConnected(action: string) {
    notifyInfo(`${action} is not connected yet.`, TOAST_ID);
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl leading-snug font-semibold">
            My drive
          </h1>
          <p className="text-sm text-muted-foreground">
            Upload, organize, and share your files.
          </p>
        </div>
        <Button
          onClick={() => notifyNotConnected("Upload")}
          aria-label="Upload files"
        >
          <UploadIcon />
          Upload
        </Button>
      </header>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "item" : "items"} in My drive
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              onClick={() => notifyNotConnected("New folder")}
            >
              <FolderPlusIcon />
              New folder
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4">
            <InputGroup className="max-w-xs">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search files"
                aria-label="Search files"
              />
            </InputGroup>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {selected.length > 0
                ? `${selected.length} selected`
                : `${files.length} ${files.length === 1 ? "item" : "items"}`}
            </p>
          </div>

          {files.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-8 pl-4">
                    <Checkbox
                      aria-label="Select all files"
                      checked={allSelected}
                      indeterminate={someSelected}
                      onCheckedChange={(checked) => toggleAll(checked === true)}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Modified
                  </TableHead>
                  <TableHead className="hidden md:table-cell">Size</TableHead>
                  <TableHead className="w-10 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => {
                  const Icon = FILE_ICONS[file.kind];
                  const isSelected = selected.includes(file.id);

                  return (
                    <TableRow
                      key={file.id}
                      className="h-9"
                      data-state={isSelected ? "selected" : undefined}
                    >
                      <TableCell className="w-8 pl-4">
                        <Checkbox
                          aria-label={`Select ${file.name}`}
                          checked={isSelected}
                          onCheckedChange={(checked) =>
                            toggleFile(file.id, checked === true)
                          }
                        />
                      </TableCell>
                      <TableCell className="max-w-0 py-2">
                        <div className="flex items-center gap-2">
                          <Icon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                          <span className="truncate" title={file.name}>
                            {file.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {file.modified}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                        {file.size}
                      </TableCell>
                      <TableCell className="w-10 pr-4">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Actions for ${file.name}`}
                              />
                            }
                          >
                            <MoreHorizontalIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem
                              onClick={() => notifyNotConnected("Download")}
                            >
                              <DownloadIcon />
                              Download
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => notifyNotConnected("Sharing")}
                            >
                              <Share2Icon />
                              Share
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() =>
                                notifyWarning(
                                  `${file.name} was not deleted. Deletion is not connected yet.`,
                                  TOAST_ID,
                                )
                              }
                            >
                              <Trash2Icon />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <Empty className="border-t px-4 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchIcon />
                </EmptyMedia>
                <EmptyTitle>No files found</EmptyTitle>
                <EmptyDescription>
                  No files match “{query}”. Try another name or clear the
                  search.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuery("")}
                >
                  Clear search
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
