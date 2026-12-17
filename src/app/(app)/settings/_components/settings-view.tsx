"use client";

import { authClient } from "@/lib/auth/client";
import { parseUser } from "@/lib/user/profile";
import { AppearanceCard } from "./appearance-card";
import { AppSettingsCard } from "./app-settings-card";
import { ProfileCard } from "./profile-card";

export function SettingsView() {
  const { data: session } = authClient.useSession();
  const currentUser = parseUser(session?.user);

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl leading-snug font-semibold">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your account and this server.
        </p>
      </header>

      <ProfileCard />

      <AppearanceCard />

      {currentUser.isAdmin ? <AppSettingsCard /> : null}
    </>
  );
}
