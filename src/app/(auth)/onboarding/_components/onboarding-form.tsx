"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, type Control } from "react-hook-form";
import { notifyError, notifySuccess } from "@/lib/ui/notify";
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { createFirstAdmin } from "../actions";
import { onboardingSchema, type OnboardingValues } from "./onboarding-schema";

const TOAST_ID = "/onboarding";

type TextFieldProps = {
  control: Control<OnboardingValues>;
  name: "username" | "email";
  id: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  type?: string;
};

function TextField({
  control,
  name,
  id,
  label,
  placeholder,
  autoComplete,
  type,
}: TextFieldProps) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <InputGroup>
            <InputGroupInput
              {...field}
              id={id}
              type={type}
              placeholder={placeholder}
              autoComplete={autoComplete}
              aria-invalid={fieldState.invalid}
            />
          </InputGroup>
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  );
}

type PasswordFieldProps = {
  control: Control<OnboardingValues>;
  name: "password" | "confirmPassword";
  id: string;
  label: string;
  placeholder: string;
  showPassword: boolean;
  onToggle: () => void;
};

function PasswordField({
  control,
  name,
  id,
  label,
  placeholder,
  showPassword,
  onToggle,
}: PasswordFieldProps) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <InputGroup>
            <InputGroupInput
              {...field}
              id={id}
              type={showPassword ? "text" : "password"}
              placeholder={placeholder}
              autoComplete="new-password"
              aria-invalid={fieldState.invalid}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={onToggle}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  );
}

export function OnboardingForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const form = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: OnboardingValues) {
    const result = await createFirstAdmin(values);

    if (result.error) {
      notifyError(result.error, TOAST_ID);
      return;
    }

    notifySuccess("Account created. Please sign in.", TOAST_ID);
    form.reset();
    router.replace("/login");
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Onboarding</CardTitle>
        <CardDescription>Create the first admin account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <TextField
              control={form.control}
              name="username"
              id="onboarding-username"
              label="Username"
              placeholder="admin"
              autoComplete="username"
            />
            <TextField
              control={form.control}
              name="email"
              id="onboarding-email"
              label="Email"
              placeholder="admin@example.com"
              autoComplete="email"
              type="email"
            />
            <PasswordField
              control={form.control}
              name="password"
              id="onboarding-password"
              label="Password"
              placeholder="At least 8 characters"
              showPassword={showPassword}
              onToggle={() => setShowPassword((value) => !value)}
            />
            <PasswordField
              control={form.control}
              name="confirmPassword"
              id="onboarding-confirm-password"
              label="Confirm password"
              placeholder="Repeat your password"
              showPassword={showConfirmPassword}
              onToggle={() => setShowConfirmPassword((value) => !value)}
            />

            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Creating..." : "Create account"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
