import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/session";
import { UUID_PATTERN } from "@/lib/files/folder";
import { readResponse } from "@/lib/files/record";
import { createReadUrl } from "@/lib/files/storage";
import { getFileById } from "@/lib/queries/file";

type FileDownloadRouteParams = {
  params: Promise<{ id: string }>;
};

// Redirects to a short-lived presigned GET so file bytes never pass through
// the app server. Minted on click so an old link cannot be replayed after the
// owner signs out.
export async function GET(
  _request: Request,
  { params }: FileDownloadRouteParams,
) {
  const user = await requireUser();

  if (!user) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { id } = await params;

  if (!UUID_PATTERN.test(id)) {
    return new NextResponse("File not found", { status: 404 });
  }

  const row = await getFileById(id, user.id);

  if (!row) {
    return new NextResponse("File not found", { status: 404 });
  }

  const url = await createReadUrl(
    row.storageKey,
    readResponse(row.mimeType, row.name, false),
  );
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "no-store");

  return response;
}
