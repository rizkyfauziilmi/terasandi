"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckIcon,
  CopyIcon,
  LinkIcon,
  LoaderCircleIcon,
  LockIcon,
  Share2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  revokeShare,
  setShareLink,
  setSharePassword,
} from "@/app/(app)/actions";
import { copyText } from "@/lib/ui/clipboard";
import {
  FILE_TOAST_ID,
  SHARE_EXPIRY_OPTIONS,
  shareExpiryLabel,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError, notifySuccess } from "@/lib/ui/notify";

import {
  sharePasswordSchema,
  type SharePasswordValues,
} from "./share-dialog-schema";

const DAY_MS = 24 * 60 * 60 * 1000;

function expiryValueFrom(expiresAt: string | null) {
  if (!expiresAt) {
    return "never";
  }

  const remaining = new Date(expiresAt).getTime() - Date.now();

  if (remaining <= 0) {
    return "expired";
  }

  const match = SHARE_EXPIRY_OPTIONS.find(
    (option) => Math.abs(remaining / DAY_MS - option.days) < 0.5,
  );

  return match ? String(match.days) : "custom";
}

function expiryValueLabel(value: string, expiresAt: string | null) {
  if (value === "never") {
    return "Never";
  }

  if (value === "expired") {
    return "Expired";
  }

  if (value === "custom") {
    return shareExpiryLabel(expiresAt);
  }

  return (
    SHARE_EXPIRY_OPTIONS.find((option) => String(option.days) === value)
      ?.label ?? "Never"
  );
}

type ShareDialogProps = {
  file: FileRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ShareDialog({ file, open, onOpenChange }: ShareDialogProps) {
  const [token, setToken] = useState(file.shareToken);
  const [expiresAt, setExpiresAt] = useState(file.shareExpiresAt);
  const [expiryValue, setExpiryValue] = useState(() =>
    expiryValueFrom(file.shareExpiresAt),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hasPassword, setHasPassword] = useState(file.sharePassword);
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const passwordForm = useForm<SharePasswordValues>({
    resolver: zodResolver(sharePasswordSchema),
    mode: "onChange",
    defaultValues: { password: "" },
  });
  // Rendered only after a click, so the server/client origin difference never
  // reaches hydration.
  const [origin] = useState(() =>
    typeof window === "undefined" ? "" : window.location.origin,
  );

  const shareUrl = token && origin ? `${origin}/s/${token}` : null;
  const displayUrl = token && origin ? `${origin}/s/${token}` : "";

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function applyExpiry(days: number | null) {
    if (isSaving) return;

    setIsSaving(true);

    try {
      const result = await setShareLink(file.id, days);

      if (result.error || !result.token) {
        throw new Error(result.error ?? "Could not update the link.");
      }

      setToken(result.token);
      setExpiresAt(result.expiresAt ?? null);
      setExpiryValue(String(days ?? "never"));
      notifySuccess(
        days === null
          ? "Public link is on with no expiry."
          : "Link expiry updated.",
        FILE_TOAST_ID,
      );
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not update the link.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;

    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      notifyError(
        "Link expired. Pick a new expiry before copying it.",
        FILE_TOAST_ID,
      );
      return;
    }

    try {
      await copyText(shareUrl);
      setCopied(true);
      notifySuccess("Link copied.", FILE_TOAST_ID);
    } catch {
      notifyError("Could not copy link.", FILE_TOAST_ID);
    }
  }

  async function applyPassword(nextPassword: string | null) {
    if (isPasswordSaving) return;

    setIsPasswordSaving(true);

    try {
      const result = await setSharePassword(file.id, nextPassword);

      if (result.error) {
        throw new Error(result.error);
      }

      setHasPassword(nextPassword !== null);
      passwordForm.reset();
      notifySuccess(
        nextPassword === null ? "Link password removed." : "Link password set.",
        FILE_TOAST_ID,
      );
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not update password.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsPasswordSaving(false);
    }
  }

  async function handleRevoke() {
    if (isRevoking) return;

    setIsRevoking(true);

    try {
      const result = await revokeShare(file.id);

      if (result.error) {
        throw new Error(result.error);
      }

      setToken(null);
      setExpiresAt(null);
      setExpiryValue("never");
      setHasPassword(false);
      passwordForm.reset();
      setConfirmRevoke(false);
      notifySuccess("Public link revoked.", FILE_TOAST_ID);
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : "Could not revoke the link.",
        FILE_TOAST_ID,
      );
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Share file</DialogTitle>
            <DialogDescription>
              {hasPassword
                ? `Anyone with the link and the password can view and download “${file.name}”.`
                : `Anyone with the link can view and download “${file.name}”.`}
            </DialogDescription>
          </DialogHeader>

          {token ? (
            <div className="flex flex-col gap-3">
              <InputGroup>
                <InputGroupAddon>
                  <LinkIcon />
                </InputGroupAddon>
                <InputGroupInput
                  readOnly
                  value={displayUrl}
                  aria-label="Share link"
                  onFocus={(event) => event.target.select()}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label={copied ? "Copied" : "Copy link"}
                    disabled={!shareUrl}
                    onClick={handleCopy}
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Select
                  value={expiryValue}
                  onValueChange={(value) => {
                    if (!value || value === "expired" || value === "custom") {
                      return;
                    }

                    void applyExpiry(value === "never" ? null : Number(value));
                  }}
                  disabled={isSaving}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-40"
                    aria-label="Link expiry"
                  >
                    {isSaving ? (
                      <LoaderCircleIcon className="animate-spin" />
                    ) : null}
                    <SelectValue>
                      {(value: string) => expiryValueLabel(value, expiresAt)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent align="start">
                    <SelectGroup>
                      <SelectItem value="never">Never</SelectItem>
                      {SHARE_EXPIRY_OPTIONS.map((option) => (
                        <SelectItem
                          key={option.days}
                          value={String(option.days)}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                      {expiryValue === "expired" ? (
                        <SelectItem value="expired" disabled>
                          Expired
                        </SelectItem>
                      ) : null}
                      {expiryValue === "custom" ? (
                        <SelectItem value="custom" disabled>
                          {shareExpiryLabel(expiresAt)}
                        </SelectItem>
                      ) : null}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isRevoking}
                  onClick={() => setConfirmRevoke(true)}
                >
                  Revoke link
                </Button>
              </div>

              <Separator />
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <LockIcon className="size-4 text-muted-foreground" />
                  Password
                </p>
                <p className="text-xs text-muted-foreground">
                  {hasPassword
                    ? "Anyone with the link must enter this password. Changing or removing it signs out unlocked visitors."
                    : "Optional. Require a password before anyone can open this link."}
                </p>
                <form
                  className="flex flex-col gap-2"
                  onSubmit={passwordForm.handleSubmit(({ password }) =>
                    applyPassword(password),
                  )}
                >
                  <FieldGroup>
                    <Controller
                      name="password"
                      control={passwordForm.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel
                            htmlFor="share-password"
                            className="sr-only"
                          >
                            Link password
                          </FieldLabel>
                          <Input
                            {...field}
                            id="share-password"
                            type="password"
                            placeholder={
                              hasPassword ? "New password" : "Password"
                            }
                            autoComplete="new-password"
                            aria-invalid={fieldState.invalid}
                          />
                          {fieldState.invalid && (
                            <FieldError errors={[fieldState.error]} />
                          )}
                        </Field>
                      )}
                    />
                  </FieldGroup>
                  <div className="flex items-center gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        isPasswordSaving || !passwordForm.formState.isValid
                      }
                    >
                      {isPasswordSaving ? (
                        <LoaderCircleIcon className="animate-spin" />
                      ) : null}
                      {hasPassword ? "Change password" : "Set password"}
                    </Button>
                    {hasPassword ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={isPasswordSaving}
                        onClick={() => void applyPassword(null)}
                      >
                        Remove Password
                      </Button>
                    ) : null}
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">
                This file is private. Create a link to let anyone open it
                without an account.
              </p>
              <Button disabled={isSaving} onClick={() => applyExpiry(null)}>
                {isSaving ? (
                  <LoaderCircleIcon className="animate-spin" />
                ) : (
                  <LinkIcon data-icon="inline-start" />
                )}
                Create link
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke public link?</AlertDialogTitle>
            <AlertDialogDescription>
              The link to “{file.name}” will stop working immediately. The file
              stays in your drive and stays private.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRevoking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isRevoking}
              onClick={handleRevoke}
            >
              {isRevoking ? "Revoking…" : "Revoke link"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ShareButton({ file }: { file: FileRecord }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Share2Icon data-icon="inline-start" />
        Share
      </Button>
      <ShareDialog file={file} open={open} onOpenChange={setOpen} />
    </>
  );
}
