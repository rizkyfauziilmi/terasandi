import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth/session";
import { listUserStorage } from "@/lib/queries/storage";

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(await listUserStorage());
}
