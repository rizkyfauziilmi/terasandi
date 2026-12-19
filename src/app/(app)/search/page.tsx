import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment, Suspense } from "react";
import { ChevronRightIcon, FolderIcon, SearchIcon } from "lucide-react";

import { FileTypeIcon } from "@/components/file-icon";
import { PageHeader } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import type { FolderCrumb } from "@/lib/files/folder";
import { FILE_DATE_FORMAT, formatBytes } from "@/lib/files/record";
import { searchDrive, type SearchResults } from "@/lib/queries/search";
import { SearchInput } from "../_components/search-input";

export const metadata: Metadata = {
  title: "Search · Terasandi",
};

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

function LocationPath({ path }: { path: FolderCrumb[] }) {
  const title = ["My drive", ...path.map((crumb) => crumb.name)].join(" / ");

  return (
    <span
      className="flex min-w-0 items-center gap-1 text-muted-foreground"
      title={title}
    >
      <Link href="/" className="shrink-0 hover:text-foreground hover:underline">
        My drive
      </Link>
      {path.map((crumb) => (
        <Fragment key={crumb.id}>
          <ChevronRightIcon className="size-3.5 shrink-0" />
          <Link
            href={`/?folder=${crumb.id}`}
            className="min-w-0 truncate hover:text-foreground hover:underline"
            title={crumb.name}
          >
            {crumb.name}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}

function FolderResults({
  query,
  folders,
}: {
  query: string;
  folders: SearchResults["folders"];
}) {
  return (
    <Card>
      <CardHeader className="border-b [.border-b]:pb-4">
        <CardTitle>Folders</CardTitle>
        <CardDescription>
          {folders.length} {folders.length === 1 ? "folder" : "folders"}{" "}
          matching “{query}”
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Modified</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {folders.map(({ record, path: location }) => (
              <TableRow key={record.id} className="h-9">
                <TableCell className="max-w-0 py-2">
                  <div className="flex items-center gap-2">
                    <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                    <Link
                      href={`/?folder=${record.id}`}
                      className="truncate font-medium hover:underline"
                      title={record.name}
                    >
                      {record.name}
                    </Link>
                  </div>
                </TableCell>
                <TableCell className="max-w-64">
                  <LocationPath path={location} />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {FILE_DATE_FORMAT.format(new Date(record.updatedAt))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function FileResults({
  query,
  files,
}: {
  query: string;
  files: SearchResults["files"];
}) {
  return (
    <Card>
      <CardHeader className="border-b [.border-b]:pb-4">
        <CardTitle>Files</CardTitle>
        <CardDescription>
          {files.length} {files.length === 1 ? "file" : "files"} matching “
          {query}”
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Modified</TableHead>
              <TableHead>Size</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {files.map(({ record, path: location }) => (
              <TableRow key={record.id} className="h-9">
                <TableCell className="max-w-0 py-2">
                  <div className="flex items-center gap-2">
                    <FileTypeIcon
                      mimeType={record.mimeType}
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <Link
                      href={`/files/${record.id}/preview`}
                      className="truncate hover:underline"
                      title={record.name}
                    >
                      {record.name}
                    </Link>
                  </div>
                </TableCell>
                <TableCell className="max-w-64">
                  <LocationPath path={location} />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {FILE_DATE_FORMAT.format(new Date(record.updatedAt))}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {formatBytes(record.size)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SearchEmpty({
  query,
  hasResults,
}: {
  query: string;
  hasResults: boolean;
}) {
  return (
    <Card>
      <CardContent className="px-2 py-4">
        <Empty className="border px-4 py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>
              {query && !hasResults
                ? `No results for “${query}”`
                : "Search your drive"}
            </EmptyTitle>
            <EmptyDescription>
              {query && !hasResults
                ? "Try another name, or check that the item is not in the trash."
                : "Enter a name to find folders and files across every folder in My drive."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CardContent>
    </Card>
  );
}

async function SearchContent({ searchParams }: SearchPageProps) {
  const user = await requireUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const requested = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (requested ?? "").trim();
  const results = query
    ? await searchDrive(user.id, query)
    : { folders: [], files: [] };
  const hasResults = results.folders.length > 0 || results.files.length > 0;

  return (
    <>
      <PageHeader
        icon={SearchIcon}
        title="Search"
        description="Find folders and files across every folder in My drive."
      />

      <Card>
        <CardContent className="px-4 py-4">
          <SearchInput showSubmit />
        </CardContent>
      </Card>

      {!hasResults ? (
        <SearchEmpty query={query} hasResults={hasResults} />
      ) : (
        <>
          {results.folders.length > 0 ? (
            <FolderResults query={query} folders={results.folders} />
          ) : null}
          {results.files.length > 0 ? (
            <FileResults query={query} files={results.files} />
          ) : null}
        </>
      )}
    </>
  );
}

function SearchSkeleton() {
  return (
    <>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-48 w-full" />
    </>
  );
}

export default function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchContent searchParams={searchParams} />
    </Suspense>
  );
}
