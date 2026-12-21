"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { GaugeIcon, SettingsIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import useSWR from "swr";

import { notifyError, notifySuccess } from "@/lib/ui/notify";
import {
  MAX_UPLOAD_CONCURRENCY,
  MIN_UPLOAD_CONCURRENCY,
} from "@/lib/settings/upload-concurrency";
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
  FieldLabel,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { updateUploadSettings } from "../actions";
import {
  uploadSettingsSchema,
  type UploadSettingsValues,
} from "./upload-settings-schema";

const TOAST_ID = "settings-uploads";

export type StoredUploadSettings = {
  concurrency: number;
};

export function UploadSettingsCard({
  initialSettings,
}: {
  initialSettings: StoredUploadSettings;
}) {
  const [pending, setPending] = useState(false);
  const { data, error, isLoading, mutate } = useSWR<StoredUploadSettings>(
    "user/upload-settings",
    async () => {
      const response = await fetch("/api/settings/upload");

      if (!response.ok) {
        throw new Error("Failed to load upload settings");
      }

      return (await response.json()) as StoredUploadSettings;
    },
    {
      fallbackData: initialSettings,
      onError: (swrError: Error) => notifyError(swrError.message, TOAST_ID),
    },
  );
  const form = useForm<UploadSettingsValues>({
    resolver: zodResolver(uploadSettingsSchema),
    defaultValues: { concurrency: "" },
  });

  useEffect(() => {
    if (data) {
      form.reset({
        concurrency: String(data.concurrency),
      });
    }
  }, [data, form]);

  async function handleSubmit(values: UploadSettingsValues) {
    setPending(true);
    const result = await updateUploadSettings({
      concurrency: Number(values.concurrency),
    });
    setPending(false);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    form.reset(values);
    notifySuccess("Upload settings saved.", TOAST_ID);
    await mutate();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <GaugeIcon className="size-4" />
          </span>
          <div className="flex flex-col gap-1">
            <CardTitle>Upload settings</CardTitle>
            <CardDescription>
              Choose how many files upload at the same time.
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
              Failed to load upload settings.
            </p>
          ) : null}
          <Controller
            name="concurrency"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="upload-concurrency">
                  <GaugeIcon className="size-4 text-muted-foreground" />
                  Parallel uploads
                </FieldLabel>
                <InputGroup className="sm:max-w-xs">
                  <InputGroupInput
                    {...field}
                    id="upload-concurrency"
                    type="text"
                    inputMode="numeric"
                    aria-invalid={fieldState.invalid}
                    disabled={isLoading || pending}
                  />
                  <InputGroupAddon align="inline-end">files</InputGroupAddon>
                </InputGroup>
                <FieldDescription>
                  Between {MIN_UPLOAD_CONCURRENCY} and {MAX_UPLOAD_CONCURRENCY}{" "}
                  files at once. The default is 4. Higher values may be limited
                  by your browser and network.
                </FieldDescription>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <div className="flex justify-end border-t pt-4">
            <Button
              type="submit"
              disabled={pending || isLoading || !form.formState.isDirty}
              aria-busy={pending}
              className="w-full sm:w-auto"
            >
              <SettingsIcon data-icon="inline-start" />
              {pending ? "Saving..." : "Save upload settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
