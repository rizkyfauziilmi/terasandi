"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, type Control } from "react-hook-form";
import { authClient } from "@/lib/auth/client";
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
import { loginSchema, type LoginValues } from "./login-schema";

const TOAST_ID = "/login";

function IdentifierField({ control }: { control: Control<LoginValues> }) {
  return (
    <Controller
      name="identifier"
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor="login-identifier">Email or username</FieldLabel>
          <InputGroup>
            <InputGroupInput
              {...field}
              id="login-identifier"
              placeholder="you@example.com or username"
              autoComplete="username"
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
  control: Control<LoginValues>;
  showPassword: boolean;
  onToggle: () => void;
};

function PasswordField({
  control,
  showPassword,
  onToggle,
}: PasswordFieldProps) {
  return (
    <Controller
      name="password"
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor="login-password">Password</FieldLabel>
          <InputGroup>
            <InputGroupInput
              {...field}
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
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

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    const identifier = values.identifier.trim();
    const { error } = identifier.includes("@")
      ? await authClient.signIn.email({
          email: identifier,
          password: values.password,
        })
      : await authClient.signIn.username({
          username: identifier,
          password: values.password,
        });

    if (error) {
      notifyError(error.message ?? "Invalid credentials", TOAST_ID);
      return;
    }

    notifySuccess("Signed in", TOAST_ID);
    form.reset();
    router.replace("/");
    router.refresh();
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Enter your credentials to continue.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <IdentifierField control={form.control} />
            <PasswordField
              control={form.control}
              showPassword={showPassword}
              onToggle={() => setShowPassword((value) => !value)}
            />
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Signing in..." : "Sign in"}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
