"use client";

import { authClient } from "@/lib/auth/client";
import { parseUser } from "@/lib/user/profile";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AppearanceCard } from "./appearance-card";
import { AppSettingsCard } from "./app-settings-card";

type ProfileCardProps = {
  name: string;
  username: string | null;
  email: string;
};

function ProfileCard({ name, username, email }: ProfileCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>Details from your signed-in account.</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="settings-name">Name</FieldLabel>
            <Input id="settings-name" value={name} readOnly />
          </Field>
          <Field>
            <FieldLabel htmlFor="settings-username">Username</FieldLabel>
            <Input id="settings-username" value={username ?? ""} readOnly />
          </Field>
          <Field>
            <FieldLabel htmlFor="settings-email">Email</FieldLabel>
            <Input id="settings-email" type="email" value={email} readOnly />
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}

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

      <ProfileCard
        name={currentUser.name}
        username={currentUser.displayUsername}
        email={currentUser.email}
      />

      <AppearanceCard />

      {currentUser.isAdmin ? <AppSettingsCard /> : null}
    </>
  );
}
