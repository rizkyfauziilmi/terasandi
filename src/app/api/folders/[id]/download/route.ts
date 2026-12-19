import { NextResponse } from "next/server";
import { Readable, PassThrough } from "node:stream";

import { requireUser } from "@/lib/auth/session";
import { contentDisposition } from "@/lib/files/record";
import { UUID_PATTERN } from "@/lib/files/folder";
import { createFolderArchive } from "@/lib/files/folder-archive";
import { getFolderArchiveData } from "@/lib/queries/folder";

type FolderDownloadRouteParams = {
  params: Promise<{ id: string }>;
};

export async function GET(
  request: Request,
  { params }: FolderDownloadRouteParams,
) {
  const user = await requireUser();

  if (!user) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { id } = await params;

  if (!UUID_PATTERN.test(id)) {
    return new NextResponse("Folder not found", { status: 404 });
  }

  const data = await getFolderArchiveData(user.id, id);

  if (!data) {
    return new NextResponse("Folder not found", { status: 404 });
  }

  const archive = createFolderArchive(data);
  const output = new PassThrough();
  const abort = () => {
    archive.abort();
    output.destroy();
  };

  request.signal.addEventListener("abort", abort, { once: true });
  archive.on("error", (error) => output.destroy(error));
  output.on("close", () => {
    request.signal.removeEventListener("abort", abort);
  });
  archive.pipe(output);

  const body = Readable.toWeb(output) as ReadableStream<Uint8Array>;
  void archive.finalize().catch((error: unknown) => {
    output.destroy(error instanceof Error ? error : undefined);
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition(
        "attachment",
        `${data.root.name}.zip`,
      ),
      "Cache-Control": "no-store",
    },
  });
}
