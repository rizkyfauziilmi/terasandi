"use client";

import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { cn } from "cn";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type ThemeOption = "light" | "dark" | "system";

const THEME_OPTIONS: {
  value: ThemeOption;
  label: string;
  icon: typeof SunIcon;
}[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

function isThemeOption(value: string | undefined): value is ThemeOption {
  return value === "light" || value === "dark" || value === "system";
}

function ThemePreview({ mode }: { mode: "light" | "dark" }) {
  return (
    <span
      className={cn(
        "flex h-24 flex-col gap-2 bg-background p-2.5",
        mode === "dark" ? "dark" : "theme-light",
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" />
        <span className="h-1.5 w-10 rounded-full bg-muted-foreground/40" />
        <span className="ml-auto h-4 w-6 rounded-sm bg-muted" />
      </span>
      <span className="flex min-h-0 flex-1 gap-2">
        <span className="flex w-1/4 flex-col gap-1.5 rounded-md bg-muted p-1.5">
          <span className="h-1.5 w-full rounded-full bg-primary/70" />
          <span className="h-1.5 w-3/4 rounded-full bg-muted-foreground/30" />
          <span className="h-1.5 w-2/3 rounded-full bg-muted-foreground/30" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-md border bg-card p-1.5">
          <span className="h-1.5 w-1/2 rounded-full bg-foreground/70" />
          <span className="h-1.5 w-full rounded-full bg-muted-foreground/25" />
          <span className="h-1.5 w-4/5 rounded-full bg-muted-foreground/25" />
          <span className="mt-auto h-3.5 w-9 rounded-sm bg-primary" />
        </span>
      </span>
    </span>
  );
}

export function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const selectedTheme = mounted
    ? isThemeOption(theme)
      ? theme
      : "system"
    : undefined;
  const value = selectedTheme ? [selectedTheme] : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose how Terasandi looks on this device.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ToggleGroup
          variant="outline"
          spacing={3}
          value={value}
          onValueChange={(next) => {
            const nextTheme = next[0];
            if (isThemeOption(nextTheme)) {
              setTheme(nextTheme);
            }
          }}
          aria-label="Theme"
          className="grid w-full grid-cols-1 items-stretch gap-3 sm:grid-cols-3"
        >
          {THEME_OPTIONS.map(({ value: option, label, icon: Icon }) => {
            const selected = selectedTheme === option;

            return (
              <ToggleGroupItem
                key={option}
                value={option}
                className="h-auto w-full flex-col items-stretch justify-start gap-2 rounded-xl p-2.5 whitespace-normal hover:bg-muted/40 aria-pressed:border-ring aria-pressed:bg-transparent aria-pressed:ring-2 aria-pressed:ring-ring/40"
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon aria-hidden />
                  {label}
                  {selected ? (
                    <CheckIcon aria-hidden className="ml-auto text-primary" />
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className="block overflow-hidden rounded-lg border"
                >
                  {option === "system" ? (
                    <span className="grid grid-cols-2 gap-px bg-border">
                      <ThemePreview mode="light" />
                      <ThemePreview mode="dark" />
                    </span>
                  ) : (
                    <ThemePreview mode={option} />
                  )}
                </span>
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </CardContent>
    </Card>
  );
}
