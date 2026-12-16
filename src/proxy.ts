import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { isAdmin } from "@/lib/auth/is-admin";
import { auth } from "@/lib/auth/server";

const GUEST_ONLY = ["/login", "/onboarding"];
const ADMIN_ONLY = ["/dashboard"];

function matchesRoute(pathname: string, routes: string[]) {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await auth.api.getSession({ headers: request.headers });

  if (session) {
    if (GUEST_ONLY.includes(pathname)) {
      return NextResponse.redirect(new URL("/", request.url));
    }

    if (matchesRoute(pathname, ADMIN_ONLY) && !isAdmin(session.user.role)) {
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
    "/dashboard",
    "/dashboard/:path*",
    "/settings",
    "/settings/:path*",
    "/login",
    "/onboarding",
  ],
};
