import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth/server";

const GUEST_ONLY = ["/login", "/onboarding"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await auth.api.getSession({ headers: request.headers });

  if (session) {
    if (GUEST_ONLY.includes(pathname)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  // No session yet: onboarding exists only while the database has no user.
  const [existingUser] = await db.select({ id: user.id }).from(user).limit(1);
  const target = existingUser ? "/login" : "/onboarding";

  if (pathname !== target) {
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/files/:path*",
    "/settings",
    "/settings/:path*",
    "/login",
    "/onboarding",
  ],
};
