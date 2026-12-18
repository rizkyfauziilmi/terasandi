import type { HLJSApi, LanguageFn } from "highlight.js";

import { extensionOf } from "@/lib/files/record";

export const MAX_HIGHLIGHT_CHARS = 100 * 1024;
export const MAX_HIGHLIGHT_LINES = 4000;

type LanguageModule = { default: LanguageFn };

const EXTENSION_LANGUAGES: Record<string, string> = {
  bash: "bash",
  c: "c",
  cc: "cpp",
  cfg: "ini",
  cjs: "javascript",
  conf: "ini",
  cpp: "cpp",
  cs: "csharp",
  css: "css",
  csx: "csharp",
  cts: "typescript",
  cxx: "cpp",
  diff: "diff",
  dockerfile: "dockerfile",
  env: "ini",
  go: "go",
  gql: "graphql",
  graphql: "graphql",
  h: "c",
  hh: "cpp",
  hpp: "cpp",
  htm: "xml",
  html: "xml",
  hxx: "cpp",
  ini: "ini",
  java: "java",
  js: "javascript",
  json: "json",
  json5: "json",
  jsonc: "json",
  jsx: "javascript",
  kt: "kotlin",
  kts: "kotlin",
  less: "less",
  lua: "lua",
  markdown: "markdown",
  md: "markdown",
  mdown: "markdown",
  mdx: "markdown",
  mkd: "markdown",
  mkdn: "markdown",
  mjs: "javascript",
  mk: "makefile",
  mts: "typescript",
  patch: "diff",
  php: "php",
  properties: "properties",
  ps1: "powershell",
  py: "python",
  pyw: "python",
  rb: "ruby",
  rs: "rust",
  scss: "scss",
  sh: "bash",
  sql: "sql",
  svg: "xml",
  swift: "swift",
  toml: "ini",
  ts: "typescript",
  tsx: "typescript",
  vue: "xml",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
  zsh: "bash",
};

const FILENAME_LANGUAGES: Record<string, string> = {
  ".bashrc": "bash",
  ".dockerignore": "ini",
  ".editorconfig": "ini",
  ".env": "ini",
  ".gitconfig": "ini",
  ".npmrc": "ini",
  ".profile": "bash",
  ".zshrc": "bash",
  containerfile: "dockerfile",
  dockerfile: "dockerfile",
  gnumakefile: "makefile",
  makefile: "makefile",
};

const MIME_LANGUAGES: Record<string, string> = {
  "application/ecmascript": "javascript",
  "application/graphql": "graphql",
  "application/javascript": "javascript",
  "application/json": "json",
  "application/sql": "sql",
  "application/toml": "ini",
  "application/typescript": "typescript",
  "application/x-httpd-php": "php",
  "application/x-python": "python",
  "application/x-sh": "bash",
  "application/x-yaml": "yaml",
  "application/xml": "xml",
  "image/svg+xml": "xml",
  "text/css": "css",
  "text/html": "xml",
  "text/javascript": "javascript",
  "text/markdown": "markdown",
  "text/x-c": "c",
  "text/x-c++": "cpp",
  "text/x-diff": "diff",
  "text/x-java": "java",
  "text/x-python": "python",
  "text/x-ruby": "ruby",
  "text/x-shellscript": "bash",
  "text/x-sql": "sql",
  "text/x-typescript": "typescript",
  "text/x-yaml": "yaml",
  "text/xml": "xml",
  "text/yaml": "yaml",
};

const FENCE_LANGUAGE_ALIASES: Record<string, string> = {
  "c#": "csharp",
  "c++": "cpp",
  docker: "dockerfile",
  golang: "go",
  shell: "bash",
};

const LANGUAGE_LOADERS: Record<string, () => Promise<LanguageModule>> = {
  bash: () => import("highlight.js/lib/languages/bash"),
  c: () => import("highlight.js/lib/languages/c"),
  cpp: () => import("highlight.js/lib/languages/cpp"),
  csharp: () => import("highlight.js/lib/languages/csharp"),
  css: () => import("highlight.js/lib/languages/css"),
  diff: () => import("highlight.js/lib/languages/diff"),
  dockerfile: () => import("highlight.js/lib/languages/dockerfile"),
  go: () => import("highlight.js/lib/languages/go"),
  graphql: () => import("highlight.js/lib/languages/graphql"),
  ini: () => import("highlight.js/lib/languages/ini"),
  java: () => import("highlight.js/lib/languages/java"),
  javascript: () => import("highlight.js/lib/languages/javascript"),
  json: () => import("highlight.js/lib/languages/json"),
  kotlin: () => import("highlight.js/lib/languages/kotlin"),
  less: () => import("highlight.js/lib/languages/less"),
  lua: () => import("highlight.js/lib/languages/lua"),
  makefile: () => import("highlight.js/lib/languages/makefile"),
  markdown: () => import("highlight.js/lib/languages/markdown"),
  php: () => import("highlight.js/lib/languages/php"),
  powershell: () => import("highlight.js/lib/languages/powershell"),
  properties: () => import("highlight.js/lib/languages/properties"),
  python: () => import("highlight.js/lib/languages/python"),
  ruby: () => import("highlight.js/lib/languages/ruby"),
  rust: () => import("highlight.js/lib/languages/rust"),
  scss: () => import("highlight.js/lib/languages/scss"),
  sql: () => import("highlight.js/lib/languages/sql"),
  swift: () => import("highlight.js/lib/languages/swift"),
  typescript: () => import("highlight.js/lib/languages/typescript"),
  xml: () => import("highlight.js/lib/languages/xml"),
  yaml: () => import("highlight.js/lib/languages/yaml"),
};

let corePromise: Promise<HLJSApi> | null = null;
const registeredLanguages = new Set<string>();

function loadCore() {
  corePromise ??= import("highlight.js/lib/core").then(
    (module) => module.default,
  );

  return corePromise;
}

function knownLanguage(language: string | undefined) {
  return language && language in LANGUAGE_LOADERS ? language : null;
}

export function languageForFile(name: string, mimeType: string) {
  const filename = name.toLowerCase();
  const fromFilename = FILENAME_LANGUAGES[filename];

  if (fromFilename) {
    return knownLanguage(fromFilename);
  }

  const extension = extensionOf(filename);
  const fromExtension = extension ? EXTENSION_LANGUAGES[extension] : null;

  if (fromExtension) {
    return knownLanguage(fromExtension);
  }

  const mime = mimeType.split(";")[0].trim().toLowerCase();
  const fromMime = MIME_LANGUAGES[mime];

  if (fromMime) {
    return knownLanguage(fromMime);
  }

  if (mime.endsWith("+json")) {
    return "json";
  }

  if (mime.endsWith("+xml")) {
    return "xml";
  }

  return null;
}

export function languageForFence(hint: string | null | undefined) {
  if (!hint) {
    return null;
  }

  const key = hint.toLowerCase();

  if (knownLanguage(key)) {
    return key;
  }

  return knownLanguage(EXTENSION_LANGUAGES[key] ?? FENCE_LANGUAGE_ALIASES[key]);
}

export function shouldHighlight(text: string) {
  if (text.length === 0 || text.length > MAX_HIGHLIGHT_CHARS) {
    return false;
  }

  let lines = 1;

  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) {
      lines += 1;

      if (lines > MAX_HIGHLIGHT_LINES) {
        return false;
      }
    }
  }

  return true;
}

// highlight.js escapes the source text, so the returned markup is safe to
// inject as HTML. Languages load on demand to keep the initial bundle small.
export async function highlightText(text: string, language: string) {
  const loader = LANGUAGE_LOADERS[language];

  if (!loader) {
    return null;
  }

  const [hljs, languageModule] = await Promise.all([loadCore(), loader()]);

  if (!registeredLanguages.has(language)) {
    hljs.registerLanguage(language, languageModule.default);
    registeredLanguages.add(language);
  }

  return hljs.highlight(text, { language, ignoreIllegals: true }).value;
}
