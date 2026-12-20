import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { user } from "@/db/schema";
import { markTourCompleted } from "@/lib/tour/status";
import { createUser, resetDatabase } from "./helpers";

describe("tour completion", () => {
  beforeEach(resetDatabase);

  it("marks the tour complete once per user", async () => {
    const account = await createUser();
    const other = await createUser();

    await markTourCompleted(account.id);

    const [first] = await db
      .select({ tourCompletedAt: user.tourCompletedAt })
      .from(user)
      .where(eq(user.id, account.id));
    expect(first?.tourCompletedAt).toBeInstanceOf(Date);

    await markTourCompleted(account.id);

    const [second] = await db
      .select({ tourCompletedAt: user.tourCompletedAt })
      .from(user)
      .where(eq(user.id, account.id));
    expect(second?.tourCompletedAt).toEqual(first?.tourCompletedAt);

    const [untouched] = await db
      .select({ tourCompletedAt: user.tourCompletedAt })
      .from(user)
      .where(eq(user.id, other.id));
    expect(untouched?.tourCompletedAt).toBeNull();
  });
});
