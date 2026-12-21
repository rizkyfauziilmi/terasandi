import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/session";
import { getUserUploadConcurrency } from "@/lib/settings/user-settings";

export async function GET() {
  const user = await requireUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    concurrency: await getUserUploadConcurrency(user.id),
  });
}
