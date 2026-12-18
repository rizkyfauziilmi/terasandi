"use client";

import { useEffect, useState } from "react";

import { highlightText, shouldHighlight } from "@/lib/files/highlight";

export function CodeBlock({
  text,
  language,
}: {
  text: string;
  language: string | null;
}) {
  const [highlighted, setHighlighted] = useState<{
    language: string;
    text: string;
    html: string;
  } | null>(null);

  useEffect(() => {
    if (!language || !shouldHighlight(text)) {
      return;
    }

    let cancelled = false;

    highlightText(text, language)
      .then((html) => {
        if (cancelled || html === null) return;
        setHighlighted({ language, text, html });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [language, text]);

  const html =
    highlighted?.language === language && highlighted.text === text
      ? highlighted.html
      : null;
  const className = language ? `hljs language-${language}` : "hljs";

  return (
    <pre className="min-h-0 flex-1 overflow-auto p-4 pr-12 font-mono text-xs leading-relaxed whitespace-pre">
      {html ? (
        <code
          key="highlighted"
          className={className}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <code key="plain" className={className}>
          {text}
        </code>
      )}
    </pre>
  );
}
