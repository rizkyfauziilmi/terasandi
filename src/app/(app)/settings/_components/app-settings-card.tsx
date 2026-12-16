"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ServerIcon,
  SettingsIcon,
  TriangleAlertIcon,
  UploadIcon,
  UserIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import useSWR from "swr";

import { BYTES_PER_GB } from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { getAppSettings, updateAppSettings } from "../actions";
import {
  appSettingsSchema,
  type AppSettingsValues,
} from "./app-settings-schema";

const TOAST_ID = "settings-app";

type StoredSettings = {
  maxUploadSizeBytes: number;
  storageCapacityBytes: number;
  defaultUserQuotaBytes: number;
};

function toGbString(bytes: number) {
  return String(Number((bytes / BYTES_PER_GB).toFixed(4)));
}

export function AppSettingsCard() {
  const [pending, setPending] = useState(false);
  const { data, error, isLoading, mutate } = useSWR<StoredSettings>(
    "admin/app-settings",
    async () => {
      const result = await getAppSettings();

      if (result.error || !result.settings) {
        throw new Error(result.error ?? "Failed to load app settings");
      }

      return result.settings;
    },
    {
      onError: (swrError: Error) => notifyError(swrError.message, TOAST_ID),
    },
  );
  const form = useForm<AppSettingsValues>({
    resolver: zodResolver(appSettingsSchema),
    defaultValues: {
      maxUploadSizeGb: "",
      storageCapacityGb: "",
      defaultUserQuotaGb: "",
    },
  });

  useEffect(() => {
    if (data) {
      form.reset({
        maxUploadSizeGb: toGbString(data.maxUploadSizeBytes),
        storageCapacityGb: toGbString(data.storageCapacityBytes),
        defaultUserQuotaGb: toGbString(data.defaultUserQuotaBytes),
      });
    }
  }, [data, form]);

  async function handleSubmit(values: AppSettingsValues) {
    setPending(true);
    const result = await updateAppSettings({
      maxUploadSizeGb: Number(values.maxUploadSizeGb),
      storageCapacityGb: Number(values.storageCapacityGb),
      defaultUserQuotaGb: Number(values.defaultUserQuotaGb),
    });
    setPending(false);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    notifySuccess("App settings saved.", TOAST_ID);
    await mutate();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <SettingsIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-1">
            <CardTitle>Storage settings</CardTitle>
            <CardDescription>
              Set upload limits and default storage for this server.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex flex-col gap-5"
        >
          {error ? (
            <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
              Failed to load app settings.
            </p>
          ) : null}
          <FieldGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Controller
              name="maxUploadSizeGb"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="max-upload-size-gb">
                    <UploadIcon className="size-4 text-muted-foreground" />
                    Maximum upload size (GB)
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      {...field}
                      id="max-upload-size-gb"
                      type="number"
                      min={0.001}
                      step="any"
                      inputMode="decimal"
                      aria-invalid={fieldState.invalid}
                      disabled={isLoading || pending}
                    />
                    <InputGroupAddon align="inline-end">GB</InputGroupAddon>
                  </InputGroup>
                  <FieldDescription>
                    Largest single file a user can upload.
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="defaultUserQuotaGb"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="default-user-quota-gb">
                    <UserIcon className="size-4 text-muted-foreground" />
                    Default user storage (GB)
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      {...field}
                      id="default-user-quota-gb"
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      aria-invalid={fieldState.invalid}
                      disabled={isLoading || pending}
                    />
                    <InputGroupAddon align="inline-end">GB</InputGroupAddon>
                  </InputGroup>
                  <FieldDescription>
                    Storage quota for new users.{" "}
                    <span className="font-medium text-foreground/80">
                      Existing quotas stay unchanged.
                    </span>
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="storageCapacityGb"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="storage-capacity-gb">
                    <ServerIcon className="size-4 text-muted-foreground" />
                    Server storage capacity (GB)
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      {...field}
                      id="storage-capacity-gb"
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      aria-invalid={fieldState.invalid}
                      disabled={isLoading || pending}
                    />
                    <InputGroupAddon align="inline-end">GB</InputGroupAddon>
                  </InputGroup>
                  <FieldDescription>
                    Total storage for all users.{" "}
                    <span className="font-medium text-foreground/80">
                      Set 0 for no limit.
                    </span>
                  </FieldDescription>
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          <div className="flex justify-end border-t pt-4">
            <Button
              type="submit"
              disabled={pending || isLoading}
              aria-busy={pending}
              className="w-full sm:w-auto"
            >
              <SettingsIcon data-icon="inline-start" />
              {pending ? "Saving..." : "Save app settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
