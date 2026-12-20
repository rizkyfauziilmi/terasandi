# Terasandi Design System

Status: v1, blue brand palette, light + dark. Derived from the installed shadcn theme (`base-nova`, Base UI) and the product's brand direction. Adjust values under **Colors** if the brand changes.

## Overview

Terasandi is a self-hosted file storage and sharing app: an alternative to Google Drive, OneDrive and Dropbox, run on your own server. Users browse folders, upload and preview files, share links, and watch storage quota.

The interface is a tool, not a landing page. White canvas, near-black ink, one neutral action color, hairlines instead of shadows. Density is compact (32px controls, 10px radius). Calm, precise, never decorative. Content is the files and their names, so chrome stays quiet.

Voice: short, direct labels. Sentence case. No exclamation marks.

Tagline: **Your files. Your control.** Use it on brand surfaces only: the sidebar header and auth screens. It states the privacy promise; it is not a marketing headline inside the drive.

## Product surfaces

| Surface       | Primary need                                                                  | Components                                                       |
| ------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Drive browser | Find a file fast; browse nested folders; multi-select; drag to move or upload | Table/list, breadcrumb, toolbar, checkbox, dropdown, empty state |
| Search        | Find folders and files across every active folder                             | Input group, table, breadcrumb path, empty state                 |
| Upload        | See progress, retry a failure, know what happens on conflict                  | Progress, toast, dialog, alert                                   |
| File preview  | Open without losing place; download and share from here                       | Dialog/sheet, button group, dropdown menu                        |
| Sharing       | Create a link, set expiry and permission, copy it                             | Dialog, select, switch, input group, toast                       |
| Recent        | Reopen a file opened or uploaded last                                         | Table, empty state                                               |
| Trash         | Restore a mis-deleted file or folder or erase it for good                     | Table, dropdown, alert dialog, empty state                       |
| Storage quota | Know how full the drive is before uploading                                   | Progress, card, alert                                            |
| Product tour  | Learn the main drive surfaces once                                            | Spotlight overlay, popover, progress, buttons                    |
| Account       | Sign in, onboarding, sessions, delete account                                 | Field, input group, card, alert dialog                           |

Two densities coexist: compact rows for the file list (32px row height) and comfortable cards for sharing and settings (16px padding).

Markdown preview (`src/components/markdown-preview.tsx`) renders `.md` files in a `Preview`/`Source` toggle inside the preview card; `.mdx` stays source-only. The rendered surface uses `.markdown-preview` rules in `src/app/globals.css` (all semantic tokens, no `dark:` overrides): 14px body, max-width 3xl, bordered tables inside a horizontal scroll wrapper, fenced code blocks reusing `highlight.js` tokens, and remote images blocked behind a "Load image" button with `referrerPolicy="no-referrer"`. Raw HTML is never rendered, unsafe URL schemes are dropped, and relative links render as disabled text.

Rules for this domain:

- File names are user content: truncate with `truncate`, never wrap; keep the extension visible where possible.
- Markdown files open in rendered preview by default with a Preview/Source toggle. Raw HTML is never executed, unsafe and relative links are not clickable, and remote images stay blocked behind a "Load image" button (loaded with `referrerPolicy="no-referrer"`).
- Destructive actions (delete, revoke link) need a confirmation dialog that names the item.
- Deleting from the drive moves the file to Trash. Only Trash deletes for good.
- Upload feedback must not block browsing. Use the toast, not a modal.
- Never signal state by color alone: add an icon or text to error, success and quota states.

## Colors

All colors are CSS variables in `src/app/globals.css`. Use the token, never a raw value.

| Role                         | Light                                             | Dark                                            | Use                              |
| ---------------------------- | ------------------------------------------------- | ----------------------------------------------- | -------------------------------- |
| `background`                 | `oklch(1 0 0)`                                    | `oklch(0.17 0.015 258)`                         | Page canvas                      |
| `foreground`                 | `oklch(0.18 0.02 258)`                            | `oklch(0.97 0.005 258)`                         | Body text                        |
| `card` / `card-foreground`   | `oklch(1 0 0)` / same as fg                       | `oklch(0.215 0.02 258)` / fg                    | Panels, form containers          |
| `popover` / `-foreground`    | `oklch(1 0 0)` / same as fg                       | `oklch(0.215 0.02 258)` / fg                    | Menus, selects, dialogs          |
| `primary` / `-foreground`    | `oklch(0.5 0.16 258)` / `oklch(0.985 0.002 258)`  | `oklch(0.72 0.14 255)` / `oklch(0.19 0.02 258)` | Primary action, checked control  |
| `secondary` / `-foreground`  | `oklch(0.965 0.01 258)`                           | `oklch(0.27 0.025 258)`                         | Secondary action                 |
| `muted` / `muted-foreground` | `oklch(0.965 0.008 258)` / `oklch(0.52 0.02 258)` | `oklch(0.27 0.02 258)` / `oklch(0.72 0.02 258)` | Disabled fills, helper text      |
| `accent` / `-foreground`     | `oklch(0.95 0.025 258)` / `oklch(0.25 0.04 258)`  | `oklch(0.3 0.03 258)` / `oklch(0.97 0.005 258)` | Hover fill, highlighted menu row |
| `destructive`                | `oklch(0.577 0.245 27.325)`                       | `oklch(0.704 0.191 22.216)`                     | Errors, delete actions           |
| `border`                     | `oklch(0.9 0.012 258)`                            | `oklch(1 0 0 / 10%)`                            | Hairlines, dividers              |
| `input`                      | `oklch(0.9 0.012 258)`                            | `oklch(1 0 0 / 15%)`                            | Field borders                    |
| `ring`                       | `oklch(0.58 0.14 258)`                            | `oklch(0.62 0.12 255)`                          | Focus ring                       |

Brand direction: a calm, trustworthy blue on a cool near-white canvas. Blue signals storage and reliability without the corporate coldness of pure grey. Dark mode is a deep blue-black, not pure black.

Measured pairs (light): `foreground`/`background` 18.8:1, `primary-foreground`/`primary` 5.9:1, `muted-foreground`/`background` 5.5:1, `destructive`/`card` 4.8:1. Dark: `foreground`/`background` 17.5:1, `primary`/`primary-foreground` 7.4:1, `muted-foreground`/`card` 7.1:1, `destructive`/`background` 6.6:1.

Chart tokens `--chart-1`…`--chart-5` are blue, teal, amber, violet, coral. Each is decorative only; pair it with a label or icon.

Code tokens `--code-keyword`, `--code-string`, `--code-comment`, `--code-number`, `--code-title`, `--code-type`, `--code-attribute`, `--code-tag`, `--code-variable`, `--code-meta`, `--code-punctuation`, `--code-addition`, `--code-deletion` color syntax in text previews through `highlight.js` classes (`.hljs-*`). All pairs are AA on light background and dark `card`; comment uses the muted foreground value in both themes.

Contrast target: WCAG AA (4.5:1 body text, 3:1 large text and UI borders). Verify every new pair.

## Dark mode

`next-themes` with `attribute="class"` sets `.dark` on `<html>`. Provider lives in `src/components/theme-provider.tsx`, wrapped in `src/app/layout.tsx`. Default is `system`; `disableTransitionOnChange` prevents color-transition flashes on switch.

Toggle: `src/components/mode-toggle.tsx`, mounted in the root header. It waits for mount before reading `resolvedTheme` so the server and client markup match.

Rules:

- Never write `dark:` overrides. Every color is a semantic token and swaps by itself.
- Add new colors as a pair (`--token` + `--token-foreground`) and define both `:root` and `.dark` values.
- Test new surfaces in both themes before merging.

## Typography

| Token            | Value               | Use                        |
| ---------------- | ------------------- | -------------------------- |
| `--font-sans`    | Geist (`next/font`) | All UI text                |
| `--font-mono`    | Geist Mono          | Code, token names, numbers |
| `--font-heading` | Geist               | Card titles, section heads |

Scale in use: `text-xs` 12px labels, `text-sm` 14px body and controls, `text-base` 16px card titles, `text-2xl` 24px section display. Line height stays Tailwind default; headings use `leading-snug`.

Rules: body copy at 14px or larger. Muted text only for secondary information, never for the only copy of a label.

## Shapes and elevation

| Token         | Value             | Use                      |
| ------------- | ----------------- | ------------------------ |
| `--radius`    | `0.625rem` (10px) | Base radius              |
| `--radius-sm` | 6px               | Badges, small controls   |
| `--radius-md` | 8px               | Inputs, buttons          |
| `--radius-lg` | 10px              | Default component radius |
| `--radius-xl` | 14px              | Cards, dialog shells     |

Elevation is a hairline, not a shadow: cards use `ring-1 ring-foreground/10`; popovers use `shadow-md` plus `ring-1 ring-foreground/10`; dialogs use `ring-1 ring-foreground/10`. No layered drop shadows.

## Spacing and layout

Tailwind 4px grid. Component internals use 8–12px padding; groups of fields use `gap-5`; page sections use 32–48px. Use `flex` with `gap-*`, never `space-x-*` / `space-y-*`.

Breakpoints: mobile-first. Auth screens are single column, centered, max width `sm`.

## Components

Installed: `button`, `card`, `field`, `input`, `input-group`, `label`, `separator`, `textarea`, `toast`.

| Component  | Rules                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Button     | One primary action per view. Sizes `xs`–`lg`, `icon` variants for icon-only.                    |
| Card       | `CardHeader` + `CardDescription` + `CardContent`; no bare `CardContent` dumps.                  |
| Field      | Use `FieldGroup` + `Field` + `FieldLabel`; errors via `FieldError`, `aria-invalid` on control.  |
| InputGroup | `InputGroupInput` / `InputGroupTextarea` inside; `InputGroupAddon` for icons and buttons.       |
| Toast      | Call `notifySuccess` / `notifyError` / `notifyInfo` / `notifyWarning` from `src/lib/notify.ts`. |

Required next, in build order:

1. `table` + `checkbox` + `dropdown-menu` — file list with selection and row actions.
2. `breadcrumb` + `tabs` — folder path and list/grid switch.
3. `progress` + `skeleton` + `empty` — upload progress, loading, empty folder.
4. `dialog` + `alert-dialog` + `select` + `switch` — share link, delete confirmation, permissions.
5. `tooltip` + `badge` — icon-only toolbar actions, file type labels.

## Do's and Don'ts

1. **Do** use semantic tokens (`bg-card`, `text-muted-foreground`). **Don't** use raw colors (`bg-blue-500`) or manual `dark:` overrides.
2. **Do** keep one primary button visible per screen region. **Don't** stack two filled buttons.
3. **Do** pair every field with a visible label. **Don't** rely on placeholder text as the label.
4. **Do** show errors next to the field. **Don't** report validation only through a toast.
5. **Do** name the file in a delete confirmation. **Don't** ask "Are you sure?" with no object.
6. **Do** keep file names on one line with `truncate`. **Don't** let a long name push actions off screen.

## Known gaps

- Dark mode is wired via `next-themes`; components still need a visual pass in dark.
- File list, upload, preview and sharing components are not installed; see **Components → Required next**.
- No icon set for file types yet; `lucide-react` is installed.
- UI copy is English while `lang="en"`; decide the product language before adding more screens.
