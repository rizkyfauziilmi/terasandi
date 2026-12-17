"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, Trash2Icon, UploadIcon, UserIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { formatBytes } from "@/lib/files/record";
import { postToStorage } from "@/lib/files/upload-client";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import {
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  avatarExtensionForMime,
} from "@/lib/user/avatar";
import { parseUser } from "@/lib/user/profile";
import {
  completeAvatarUpload,
  createAvatarUpload,
  removeAvatar,
  updateProfile,
} from "../actions";
import { profileSchema, type ProfileValues } from "./profile-schema";

const TOAST_ID = "settings-profile";

export function ProfileCard() {
  const { data: session, refetch } = authClient.useSession();
  const currentUser = parseUser(session?.user);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { username: "" },
  });

  const sessionUsername = session?.user.username ?? "";
  const sessionDisplayUsername =
    session?.user.displayUsername ?? sessionUsername;
  const sessionUserId = session?.user.id ?? null;

  useEffect(() => {
    if (!sessionUserId) {
      return;
    }

    form.reset({ username: sessionUsername });
  }, [sessionUserId, sessionUsername, sessionDisplayUsername, form]);

  async function handleFile(file: File) {
    if (file.size < 1) {
      notifyError("Choose an image to upload.", TOAST_ID);
      return;
    }

    if (file.size > AVATAR_MAX_BYTES) {
      notifyError(
        `Image is larger than ${formatBytes(AVATAR_MAX_BYTES)}.`,
        TOAST_ID,
      );
      return;
    }

    if (!avatarExtensionForMime(file.type)) {
      notifyError("Use a PNG, JPG, WebP or GIF image.", TOAST_ID);
      return;
    }

    setUploading(true);
    const created = await createAvatarUpload({
      type: file.type,
      size: file.size,
    });

    if (created.error || !created.url || !created.fields || !created.ext) {
      setUploading(false);
      notifyError(created.error ?? "Could not start upload.", TOAST_ID);
      return;
    }

    const postError = await postToStorage(created.url, created.fields, file);

    if (postError) {
      setUploading(false);
      notifyError("Could not upload photo.", TOAST_ID);
      return;
    }

    const completed = await completeAvatarUpload({ ext: created.ext });
    setUploading(false);

    if (completed.error) {
      notifyError(completed.error, TOAST_ID);
      return;
    }

    notifySuccess("Profile photo updated.", TOAST_ID);
    await refetch();
  }

  async function handleRemove() {
    setRemoving(true);
    const result = await removeAvatar();
    setRemoving(false);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    notifySuccess("Profile photo removed.", TOAST_ID);
    await refetch();
  }

  async function handleSubmit(values: ProfileValues) {
    setSaving(true);
    const result = await updateProfile({
      username: values.username,
    });
    setSaving(false);

    if (result.error) {
      if (result.field) {
        form.setError(result.field, { message: result.error });
      } else {
        notifyError(result.error, TOAST_ID);
      }
      return;
    }

    form.reset({ username: values.username });
    notifySuccess("Profile saved.", TOAST_ID);
    await refetch();
  }

  const busy = uploading || removing;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UserIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-1">
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              Manage your username and profile photo.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar
            name={currentUser.name}
            image={currentUser.image}
            initials={currentUser.initials}
            className="size-16"
          />
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2Icon
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : (
                  <UploadIcon data-icon="inline-start" />
                )}
                {uploading ? "Uploading..." : "Upload photo"}
              </Button>
              {currentUser.image ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleRemove}
                >
                  <Trash2Icon data-icon="inline-start" />
                  {removing ? "Removing..." : "Remove"}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              PNG, JPG, WebP or GIF. Up to {formatBytes(AVATAR_MAX_BYTES)}.
            </p>
          </div>
          <Input
            ref={fileInputRef}
            type="file"
            accept={AVATAR_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";

              if (file) {
                void handleFile(file);
              }
            }}
          />
        </div>

        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup>
            <Controller
              name="username"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="settings-username">Username</FieldLabel>
                  <Input
                    {...field}
                    id="settings-username"
                    autoComplete="username"
                    aria-invalid={fieldState.invalid}
                    disabled={saving}
                  />
                  <FieldDescription>
                    3-30 characters. Letters, numbers, underscores, or dots.
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Field>
              <FieldLabel htmlFor="settings-email">Email</FieldLabel>
              <Input
                id="settings-email"
                type="email"
                value={currentUser.email}
                disabled
              />
              <FieldDescription>
                Contact an admin to change your email.
              </FieldDescription>
            </Field>

            <div className="flex justify-end border-t pt-4">
              <Button
                type="submit"
                disabled={saving || !form.formState.isDirty}
                aria-busy={saving}
                className="w-full sm:w-auto"
              >
                {saving ? "Saving..." : "Save profile"}
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
