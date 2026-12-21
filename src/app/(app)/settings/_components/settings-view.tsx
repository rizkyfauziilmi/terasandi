import { SettingsIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { AppearanceCard } from "./appearance-card";
import { AppSettingsCard, type StoredSettings } from "./app-settings-card";
import { ProfileCard } from "./profile-card";
import {
  UploadSettingsCard,
  type StoredUploadSettings,
} from "./upload-settings-card";

export function SettingsView({
  isAdmin,
  uploadSettings,
  appSettings,
}: {
  isAdmin: boolean;
  uploadSettings: StoredUploadSettings;
  appSettings: StoredSettings | null;
}) {
  return (
    <>
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        description="Manage your account and this server."
      />

      <ProfileCard />

      <AppearanceCard />

      <UploadSettingsCard initialSettings={uploadSettings} />

      {isAdmin && appSettings ? (
        <AppSettingsCard initialSettings={appSettings} />
      ) : null}
    </>
  );
}
