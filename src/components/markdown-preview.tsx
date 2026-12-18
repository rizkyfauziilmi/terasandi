"use client";

import { ImageOffIcon } from "lucide-react";
import {
  isValidElement,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import { CodeBlock } from "@/components/code-block";
import { Button } from "@/components/ui/button";
import { languageForFence } from "@/lib/files/highlight";

const SAFE_URL = /^(https?:|mailto:|tel:)/i;
const REMOTE_IMAGE = /^https?:\/\//i;

function urlTransform(url: string) {
  const trimmed = url.trim();

  if (!trimmed) {
    return "";
  }

  if (trimmed.startsWith("#") || SAFE_URL.test(trimmed)) {
    return trimmed;
  }

  return "";
}

function MarkdownLink({
  href,
  children,
}: {
  href?: string;
  children?: ReactNode;
}) {
  if (!href) {
    return <span className="markdown-link-disabled">{children}</span>;
  }

  if (SAFE_URL.test(href)) {
    const external = /^https?:/i.test(href);

    return (
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer nofollow ugc" : undefined}
      >
        {children}
      </a>
    );
  }

  return <a href={href}>{children}</a>;
}

function imageHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function MarkdownImage({
  src,
  alt,
  title,
}: {
  src?: string | Blob;
  alt?: string;
  title?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = typeof src === "string" ? src : "";
  const remote = REMOTE_IMAGE.test(url);
  const host = remote ? imageHost(url) : null;

  if (remote && loaded && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt ?? ""}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="markdown-image"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      className="my-2 flex w-fit max-w-full items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-xs"
      role="group"
    >
      <ImageOffIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <span className="min-w-0">
        <span className="block truncate font-medium text-foreground">
          {alt || "Image"}
        </span>
        <span className="block text-muted-foreground">
          {failed
            ? "Could not load image."
            : remote
              ? `Blocked from ${host ?? "external site"}`
              : "Image is not available in preview."}
        </span>
      </span>
      {remote && !failed ? (
        <Button
          type="button"
          variant="outline"
          size="xs"
          aria-label={alt ? `Load image: ${alt}` : "Load image"}
          onClick={() => setLoaded(true)}
        >
          Load image
        </Button>
      ) : null}
    </span>
  );
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(textOf).join("");
  }

  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }

  return "";
}

function MarkdownPre({ children }: { children?: ReactNode }) {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    return <pre>{children}</pre>;
  }

  const className =
    typeof children.props.className === "string"
      ? children.props.className
      : "";
  const hint = /language-([\w+-]+)/.exec(className)?.[1];

  return (
    <CodeBlock
      text={textOf(children.props.children)}
      language={languageForFence(hint)}
      className="my-4 flex-none overflow-x-auto rounded-lg border bg-muted/40 p-3"
    />
  );
}

function MarkdownTable({ children }: { children?: ReactNode }) {
  return (
    <div className="markdown-table-wrap">
      <table>{children}</table>
    </div>
  );
}

const markdownComponents: Components = {
  a: MarkdownLink,
  img: MarkdownImage,
  pre: MarkdownPre,
  table: MarkdownTable,
};

function handleContentClick(event: ReactMouseEvent<HTMLElement>) {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const anchor = target.closest<HTMLAnchorElement>('a[href^="#"]');
  const href = anchor?.getAttribute("href");

  if (!href || href === "#") {
    return;
  }

  const id = decodeURIComponent(href.slice(1));
  const element = Array.from(event.currentTarget.querySelectorAll("[id]")).find(
    (candidate) => candidate.id === id,
  );

  if (!element) {
    return;
  }

  event.preventDefault();
  element.scrollIntoView({ block: "start" });
}

export function MarkdownPreview({ text }: { text: string }) {
  if (!text) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
        This file is empty.
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <article
        className="markdown-preview mx-auto max-w-3xl p-6"
        onClick={handleContentClick}
      >
        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeSlug]}
          urlTransform={urlTransform}
          components={markdownComponents}
        >
          {text}
        </Markdown>
      </article>
    </div>
  );
}
