"use server";

import { headers } from "next/headers";

import { getFileByShareToken } from "@/lib/queries/file";
import { SHARE_TOKEN_PATTERN } from "@/lib/files/record";
import {
  clearShareFailures,
  grantShareAccess,
  isShareLocked,
  recordShareFailure,
  shareClientIp,
  verifySharePassword,
} from "@/lib/files/share-access";

const INVALID = "This link is not valid.";

export async function unlockSharedFile(
  token: string,
  password: string,
): Promise<{ error?: string }> {
  if (!SHARE_TOKEN_PATTERN.test(token)) {
    return { error: INVALID };
  }

  const row = await getFileByShareToken(token);

  if (
    !row ||
    !row.sharePasswordHash ||
    (row.shareExpiresAt !== null &&
      new Date(row.shareExpiresAt).getTime() <= Date.now())
  ) {
    return { error: INVALID };
  }

  const key = `${token}:${shareClientIp(await headers())}`;

  if (await isShareLocked(key)) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }

  if (
    !password ||
    !(await verifySharePassword(password, row.sharePasswordHash))
  ) {
    await recordShareFailure(key);
    return { error: "Wrong password." };
  }

  await clearShareFailures(key);
  await grantShareAccess(token, row.sharePasswordHash);

  return {};
}
