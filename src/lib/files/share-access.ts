import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { hashPassword, verifyPassword } from "better-auth/crypto";

import { getRedis } from "@/lib/redis";

const GRANT_COOKIE = "share_access";
const GRANT_TTL_SECONDS = 12 * 60 * 60;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_SECONDS = 15 * 60;
const FAILURE_KEY_PREFIX = "share:fail:";

export function hashSharePassword(password: string) {
  return hashPassword(password);
}

export function verifySharePassword(password: string, hash: string) {
  return verifyPassword({ password, hash });
}

function secret() {
  const value = process.env.BETTER_AUTH_SECRET;

  if (!value) {
    throw new Error("BETTER_AUTH_SECRET is not set");
  }

  return value;
}

// The hash is part of the signature, so changing or removing the password
// invalidates grants that were already handed out.
function grantSignature(token: string, hash: string) {
  return createHmac("sha256", secret())
    .update(`${token}:${hash}`)
    .digest("base64url");
}

export async function hasShareAccess(token: string, hash: string) {
  const value = (await cookies()).get(GRANT_COOKIE)?.value;

  if (!value) {
    return false;
  }

  const expected = grantSignature(token, hash);
  const received = Buffer.from(value);
  const wanted = Buffer.from(expected);

  return received.length === wanted.length && timingSafeEqual(received, wanted);
}

// Better Auth flags its own cookies from the scheme of BETTER_AUTH_URL. Copy
// that rule so a LAN install on plain HTTP and a VPS behind TLS both work: a
// Secure cookie sent over HTTP is dropped, which keeps asking for the password.
function secureCookies() {
  return (process.env.BETTER_AUTH_URL ?? "").startsWith("https://");
}

export async function grantShareAccess(token: string, hash: string) {
  (await cookies()).set(GRANT_COOKIE, grantSignature(token, hash), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: `/s/${token}`,
    maxAge: GRANT_TTL_SECONDS,
  });
}

function failureKey(key: string) {
  return `${FAILURE_KEY_PREFIX}${key}`;
}

// Redis failing open keeps the link usable during an outage: the password hash
// is still the real gate, and this limit only slows guessing down.
export async function isShareLocked(key: string) {
  try {
    const count = await (await getRedis()).get(failureKey(key));

    return Number(count ?? 0) >= MAX_FAILURES;
  } catch (error) {
    console.error("Could not read the share password limit", error);
    return false;
  }
}

export async function recordShareFailure(key: string) {
  try {
    // MULTI keeps the counter and its TTL together; NX stops later failures
    // from extending the window.
    await (
      await getRedis()
    )
      .multi()
      .incr(failureKey(key))
      .expire(failureKey(key), FAILURE_WINDOW_SECONDS, "NX")
      .exec();
  } catch (error) {
    console.error("Could not record a share password failure", error);
  }
}

export async function clearShareFailures(key: string) {
  try {
    await (await getRedis()).del(failureKey(key));
  } catch (error) {
    console.error("Could not clear the share password limit", error);
  }
}
