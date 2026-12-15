"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";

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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { unlockSharedFile } from "../actions";
import { unlockSchema, type UnlockValues } from "./unlock-form-schema";

export function UnlockForm({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm<UnlockValues>({
    resolver: zodResolver(unlockSchema),
    defaultValues: { password: "" },
  });

  async function onSubmit({ password }: UnlockValues) {
    const result = await unlockSharedFile(token, password).catch(() => ({
      error: "Could not verify the password.",
    }));

    if (result.error) {
      form.setError("password", { type: "server", message: result.error });
      return;
    }

    form.reset();
    router.refresh();
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LockIcon className="size-4" />
          Password required
        </CardTitle>
        <CardDescription>
          Enter the password the owner shared with you to open this file.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <Controller
              name="password"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="share-password">Password</FieldLabel>
                  <Input
                    {...field}
                    id="share-password"
                    type="password"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Checking..." : "Open file"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
