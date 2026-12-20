"use client";

import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  LoaderCircleIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { CodeBlock } from "@/components/code-block";
import { FileTypeIcon } from "@/components/file-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { createDownloadUrl, markFileViewed } from "@/app/(app)/actions";
import { copyText } from "@/lib/ui/clipboard";
import { languageForFile } from "@/lib/files/highlight";
import { canRenderMarkdown } from "@/lib/files/markdown";
import {
  extensionOf,
  FILE_DATE_FORMAT,
  formatBytes,
  PREVIEW_TEXT_BYTES,
  previewKindFromMime,
  type FileRecord,
} from "@/lib/files/record";
import { notifyError } from "@/lib/ui/notify";

const MarkdownPreview = dynamic(
  () =>
    import("@/components/markdown-preview").then(
      (module) => module.MarkdownPreview,
    ),
  {
    loading: () => (
      <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon className="size-4 animate-spin" />
        Rendering preview…
      </div>
    ),
  },
);

function DownloadButton({
  file,
  downloadUrl,
}: {
  file: FileRecord;
  downloadUrl?: string;
}) {
  if (downloadUrl) {
    return (
      <Button nativeButton={false} render={<a href={downloadUrl} />}>
        <DownloadIcon data-icon="inline-start" />
        Download
      </Button>
    );
  }

  return (
    <Button
      type="button"
      onClick={async () => {
        const result = await createDownloadUrl(file.id).catch(() => null);

        if (!result?.url) {
          notifyError(result?.error ?? "Could not download file.");
          return;
        }

        window.location.assign(result.url);
      }}
    >
      <DownloadIcon data-icon="inline-start" />
      Download
    </Button>
  );
}

function PreviewFallback({ file }: { file: FileRecord }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-xl bg-muted">
        <FileTypeIcon
          mimeType={file.mimeType}
          className="size-8 text-muted-foreground"
        />
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-medium">Preview not available</p>
        <p className="max-w-sm text-sm text-balance text-muted-foreground">
          This file type cannot be shown in the browser. Download it to open it.
        </p>
      </div>
    </div>
  );
}

function TextPreview({ file, url }: { file: FileRecord; url: string }) {
  const [text, setText] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [copied, setCopied] = useState(false);
  const markdown = canRenderMarkdown(file.name, file.mimeType);
  const [mode, setMode] = useState<"preview" | "source">(
    markdown ? "preview" : "source",
  );

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      if (file.size === 0) {
        setStatus("done");
        return;
      }

      try {
        const response = await fetch(url, {
          headers: { Range: `bytes=0-${PREVIEW_TEXT_BYTES - 1}` },
          signal: controller.signal,
        });

        if (!response.ok && response.status !== 206) {
          throw new Error("Could not load preview.");
        }

        setText(await response.text());
        // The direct fetch cannot read Content-Range without CORS exposure.
        setTruncated(file.size > PREVIEW_TEXT_BYTES);
        setStatus("done");
      } catch {
        if (controller.signal.aborted) return;
        setStatus("error");
      }
    }

    void load();

    return () => controller.abort();
  }, [url, file.size]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!text) return;

    try {
      await copyText(text);
      setCopied(true);
    } catch {
      setCopied(false);
      notifyError("Could not copy to clipboard.");
    }
  }

  if (status === "loading") {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon className="size-4 animate-spin" />
        Loading preview…
      </div>
    );
  }

  if (status === "error") {
    return <PreviewFallback file={file} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
        {markdown ? (
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            value={[mode]}
            onValueChange={(next) => {
              const nextMode = next[0];

              if (nextMode === "preview" || nextMode === "source") {
                setMode(nextMode);
              }
            }}
            aria-label="Preview mode"
          >
            <ToggleGroupItem value="preview">Preview</ToggleGroupItem>
            <ToggleGroupItem value="source">Source</ToggleGroupItem>
          </ToggleGroup>
        ) : (
          <span aria-hidden="true" />
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={handleCopy}
          disabled={!text}
          aria-label={copied ? "Copied to clipboard" : "Copy preview text"}
          title={copied ? "Copied" : "Copy"}
        >
          {copied ? (
            <CheckIcon className="size-4" />
          ) : (
            <CopyIcon className="size-4" />
          )}
        </Button>
      </div>
      {truncated ? (
        <p className="shrink-0 border-b bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
          Showing the first 256 KB of this file.
        </p>
      ) : null}
      {markdown && mode === "preview" ? (
        <MarkdownPreview text={text} />
      ) : (
        <CodeBlock
          text={text}
          language={languageForFile(file.name, file.mimeType)}
        />
      )}
    </div>
  );
}

export function FilePreview({
  file,
  contentUrl,
  downloadUrl,
  shareAction,
  backHref,
}: {
  file: FileRecord;
  contentUrl: string;
  downloadUrl?: string;
  shareAction?: ReactNode;
  backHref?: string;
}) {
  const kind = previewKindFromMime(file.mimeType);
  const url = contentUrl;
  const [mediaFailed, setMediaFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Cache Components hides routes with Activity instead of unmounting them, so
  // display: none does not stop playback. Pause on hide and keep the position.
  useLayoutEffect(() => {
    return () => {
      videoRef.current?.pause();
      audioRef.current?.pause();
    };
  }, []);

  // Marked on mount from the client so a prefetched page is not counted as opened.
  useEffect(() => {
    void markFileViewed(file.id).catch(() => {});
  }, [file.id]);

  function content() {
    if (mediaFailed) {
      return <PreviewFallback file={file} />;
    }

    switch (kind) {
      case "image":
        return (
          <div className="flex h-full items-center justify-center p-4">
            {/* Plain img: the content route is already authenticated and sized. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={file.name}
              className="max-h-full max-w-full object-contain"
              onError={() => setMediaFailed(true)}
            />
          </div>
        );
      case "video":
        return (
          <div className="flex h-full items-center justify-center bg-muted/40 p-2">
            <video
              ref={videoRef}
              src={url}
              controls
              preload="metadata"
              className="max-h-full max-w-full"
              onError={() => setMediaFailed(true)}
            >
              Your browser cannot play this video.
            </video>
          </div>
        );
      case "audio":
        return (
          <div className="flex h-full flex-col items-center justify-center gap-6 p-6">
            <div className="flex size-24 items-center justify-center rounded-2xl bg-muted">
              <FileTypeIcon
                mimeType={file.mimeType}
                className="size-12 text-muted-foreground"
              />
            </div>
            <audio
              ref={audioRef}
              src={url}
              controls
              preload="metadata"
              className="w-full max-w-md"
              onError={() => setMediaFailed(true)}
            >
              Your browser cannot play this audio.
            </audio>
          </div>
        );
      case "pdf":
        return (
          <object
            data={url}
            type="application/pdf"
            className="h-full w-full"
            aria-label={file.name}
          >
            <PreviewFallback file={file} />
          </object>
        );
      case "text":
        return <TextPreview key={file.id} file={file} url={url} />;
      default:
        return <PreviewFallback file={file} />;
    }
  }

  return (
    <div className="flex h-[calc(100vh-6.5rem)] flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FileTypeIcon
              mimeType={file.mimeType}
              className="size-5 text-muted-foreground"
            />
          </div>
          <div className="min-w-0">
            <h1
              className="truncate font-heading text-xl leading-snug font-semibold"
              title={file.name}
            >
              {file.name}
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              {extensionOf(file.name)?.toUpperCase() ?? "FILE"} ·{" "}
              {formatBytes(file.size)} ·{" "}
              {FILE_DATE_FORMAT.format(new Date(file.createdAt))}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {backHref ? (
            <Button
              nativeButton={false}
              variant="outline"
              render={<Link href={backHref} />}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              {file.folderId ? "Back to folder" : "Back to My drive"}
            </Button>
          ) : null}
          {shareAction}
          <DownloadButton file={file} downloadUrl={downloadUrl} />
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-card">
        {content()}
      </div>
    </div>
  );
}

export function FilePreviewSkeleton() {
  return (
    <div className="mx-auto flex h-[calc(100svh-3.5rem)] w-full flex-col gap-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-lg" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="min-h-0 flex-1 rounded-xl" />
    </div>
  );
}
