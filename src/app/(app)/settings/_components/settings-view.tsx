"use client";

import { SettingsIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { authClient } from "@/lib/auth/client";
import { parseUser } from "@/lib/user/profile";
import { AppearanceCard } from "./appearance-card";
import { AppSettingsCard } from "./app-settings-card";
import { ProfileCard } from "./profile-card";
import { UploadSettingsCard } from "./upload-settings-card";

export function SettingsView() {
  const { data: session } = authClient.useSession();
  const currentUser = parseUser(session?.user);

  return (
    <>
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        description="Manage your account and this server."
      />

      <ProfileCard />

      <AppearanceCard />

      <UploadSettingsCard />

      {currentUser.isAdmin ? <AppSettingsCard /> : null}
    </>
  );
}
