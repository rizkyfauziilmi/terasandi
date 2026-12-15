"use server";

import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import {
  onboardingSchema,
  type OnboardingValues,
} from "./_components/onboarding-schema";

export async function createFirstAdmin(values: OnboardingValues) {
  const parsed = onboardingSchema.safeParse(values);

  if (!parsed.success) {
    return { error: "Invalid account details" };
  }

  const [existingUser] = await db.select({ id: user.id }).from(user).limit(1);

  if (existingUser) {
    return { error: "Onboarding is closed. Ask an admin for an account." };
  }

  try {
    await auth.api.createUser({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
        name: parsed.data.email.split("@")[0],
        role: "admin",
        data: { username: parsed.data.username },
      },
    });
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Failed to create account",
    };
  }

  return { success: true };
}
