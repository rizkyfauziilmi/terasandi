import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { user } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import { createReadUrl } from "@/lib/files/storage";
import {
  AVATAR_MIME_TYPES,
  avatarStorageKey,
  parseAvatarExtension,
  parseAvatarUrl,
} from "@/lib/user/avatar";

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

type AvatarRouteParams = {
  params: Promise<{ userId: string; ext: string }>;
};

// Redirects to a short-lived presigned GET so image bytes never pass through
// the app server. The version query only busts browser caches.
export async function GET(_request: Request, { params }: AvatarRouteParams) {
  const currentUser = await requireUser();

  if (!currentUser) {
    return new NextResponse(null, { status: 401 });
  }

  const { userId, ext } = await params;
  const extension = parseAvatarExtension(ext);

  if (!USER_ID_PATTERN.test(userId) || !extension) {
    return new NextResponse(null, { status: 404 });
  }

  const [row] = await db
    .select({ image: user.image })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const parsed = parseAvatarUrl(row?.image);

  if (!parsed || parsed.userId !== userId || parsed.ext !== extension) {
    return new NextResponse(null, { status: 404 });
  }

  const url = await createReadUrl(avatarStorageKey(userId, extension), {
    contentDisposition: "inline",
    contentType: AVATAR_MIME_TYPES[extension],
  });
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "private, max-age=300");

  return response;
}
