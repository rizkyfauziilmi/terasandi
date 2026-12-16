import { ClockIcon } from "lucide-react";
import Link from "next/link";

import { FileTypeIcon } from "@/components/file-icon";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FILE_DATE_FORMAT, type FileRecord } from "@/lib/files/record";

function RecentFileRow({ file }: { file: FileRecord }) {
  return (
    <TableRow className="h-9">
      <TableCell className="max-w-0 py-2 pl-4">
        <div className="flex items-center gap-2">
          <FileTypeIcon
            mimeType={file.mimeType}
            className="size-4 shrink-0 text-muted-foreground"
          />
          <Link
            href={`/files/${file.id}/preview`}
            className="truncate hover:underline"
            title={file.name}
          >
            {file.name}
          </Link>
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {FILE_DATE_FORMAT.format(new Date(file.lastViewedAt ?? file.createdAt))}
      </TableCell>
    </TableRow>
  );
}

export function RecentFiles({ files }: { files: FileRecord[] }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Recent
        </h1>
        <p className="text-sm text-muted-foreground">
          Files you opened or uploaded most recently.
        </p>
      </header>

      <Card>
        <CardHeader className="border-b [.border-b]:pb-4">
          <CardTitle>Recent files</CardTitle>
          <CardDescription>
            {files.length} {files.length === 1 ? "file" : "files"}
          </CardDescription>
        </CardHeader>

        <CardContent className="px-2">
          {files.length === 0 ? (
            <Empty className="border px-4 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ClockIcon />
                </EmptyMedia>
                <EmptyTitle>No recent files yet</EmptyTitle>
                <EmptyDescription>
                  Upload a file or open one from My drive to see it here.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Last opened</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => (
                  <RecentFileRow key={file.id} file={file} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
