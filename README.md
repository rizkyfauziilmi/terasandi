# Terasandi

**Your files. Your control.**

Terasandi is a self-hosted file storage app — a private alternative to Google
Drive, OneDrive, and Dropbox. It runs on your own server, stores files in
S3-compatible storage, and keeps account management in your hands.

## Features

- 🗂️ **Drive browser** — nested folders, global search, multi-select, move, rename, trash, restore, drag-and-drop, and download files or folders as ZIP archives.
- 📤 **Drag-and-drop uploads** — drop files or OS folders on the page, onto a folder row, or in the upload dialog. Nested folder structure is preserved, with per-file progress, retries, and configurable size limits.
- 👁️ **In-browser previews** — images, video, audio, PDFs, and text files. Markdown gets rendered preview with a source toggle, and code gets syntax highlighting.
- 🔗 **Sharing links** — create public links, set an expiry, add a password, and revoke access from the Shared page.
- ⭐ **Recent, starred, and shared views** — jump back to recent files, keep favorites handy, and manage active share links.
- 🗑️ **Trash with restore** — deleting moves files to Trash first; restore them or delete permanently from Trash.
- 🔐 **Private accounts** — email or username sign-in; public sign-up is disabled.
- 🧭 **First-run tour** — spotlight walkthrough of the drive, search, upload, storage, account menu, and admin dashboard, replayable from the user menu.
- 🚀 **First-run onboarding** — the first account becomes the root admin.
- 👥 **User management** — admins create users, change roles, ban or unban, impersonate, inspect per-user sessions, revoke sessions, remove access, and adjust storage quotas from the Dashboard. The root admin cannot be demoted, banned, impersonated, or removed.
- 💾 **Storage settings** — admins set the maximum upload size, total server storage capacity, and default quota for new users from Settings, without editing `.env`.
- ☁️ **S3-compatible storage** — uploads and downloads go straight from the browser to storage through presigned URLs; file bytes never pass through the app.
- 👤 **Profile settings** — update your name, username, and profile photo. Avatars are stored in S3/MinIO and served through presigned URLs.
- 🌗 **Light and dark themes.**

## Tech stack

| Layer      | Choice                                                        |
| ---------- | ------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Server Actions, Turbopack)            |
| UI         | React 19, Tailwind CSS v4, shadcn/ui on Base UI, Lucide icons |
| Auth       | Better Auth with the admin and username plugins               |
| Database   | PostgreSQL with Drizzle ORM and drizzle-kit migrations        |
| Storage    | S3-compatible object storage (MinIO in development)           |
| Validation | Zod and React Hook Form                                       |

## Requirements

- Node.js >= 20.9
- pnpm 12 (`corepack enable`)
- Docker with Compose for Postgres and MinIO

## Local development

1. Install dependencies and create the environment file:

   ```bash
   pnpm install
   cp .env.example .env
   ```

2. Set `BETTER_AUTH_SECRET` in `.env` (`openssl rand -base64 32`). The default
   Postgres and MinIO values in `.env.example` work for local development.

3. Start Postgres and MinIO, then apply migrations:

   ```bash
   pnpm db:up
   pnpm storage:up
   pnpm db:push
   ```

4. Start the dev server:

   ```bash
   pnpm dev
   ```

5. Open [http://localhost:3000](http://localhost:3000). With an empty database
   you land on onboarding, where you create the first admin account.

## Testing

```bash
pnpm test       # unit + integration
pnpm test:e2e   # Playwright; install the browser once with
                # pnpm exec playwright install chromium
```

Integration and e2e create `terasandi_test` and `terasandi_e2e` from
`DATABASE_URL` and apply migrations, so the Postgres container must be running.
E2E builds the app and serves it on port 3100.

## Environment variables

All variables live in `.env`; `.env.example` documents the full set.

| Variable                                    | Purpose                                                               |
| ------------------------------------------- | --------------------------------------------------------------------- |
| `DATABASE_URL`                              | PostgreSQL connection string.                                         |
| `BETTER_AUTH_URL`                           | Public origin of the app; also determines whether cookies are secure. |
| `BETTER_AUTH_SECRET`                        | Signing secret for sessions. Required outside local defaults.         |
| `BETTER_AUTH_TRUSTED_ORIGINS`               | Extra origins allowed to call the auth API, comma separated.          |
| `S3_ENDPOINT`                               | Storage URL reachable **by the browser** (presigned URLs use it).     |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Storage credentials.                                                  |
| `S3_BUCKET`                                 | Bucket name; created on first upload.                                 |
| `S3_REGION`, `S3_FORCE_PATH_STYLE`          | S3 client options (defaults suit MinIO).                              |

## Scripts

| Script                             | Description                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm dev`                         | Start the dev server.                                                               |
| `pnpm build`                       | Production build (standalone output).                                               |
| `pnpm start`                       | Serve the standalone build locally (`node .next/standalone/server.js`).             |
| `pnpm check`                       | Format check, lint, and build.                                                      |
| `pnpm test`                        | Unit and integration tests.                                                         |
| `pnpm test:unit`                   | Vitest unit tests (no database).                                                    |
| `pnpm test:integration`            | Vitest integration tests against a separate Postgres database.                      |
| `pnpm test:e2e`                    | Playwright end-to-end tests against a production build.                             |
| `pnpm lint`                        | ESLint.                                                                             |
| `pnpm format`                      | Format with Prettier.                                                               |
| `pnpm db:up` / `db:down`           | Start / stop the Postgres container.                                                |
| `pnpm db:generate`                 | Generate a Drizzle migration from the schema.                                       |
| `pnpm db:migrate`                  | Apply pending migrations.                                                           |
| `pnpm db:push`                     | Push the schema directly. Local throwaway databases only; records no history.       |
| `pnpm db:studio`                   | Open Drizzle Studio.                                                                |
| `pnpm storage:up` / `storage:down` | Start / stop the MinIO container.                                                   |
| `pnpm docker:up` / `docker:down`   | Start / stop the whole compose stack.                                               |
| `pnpm prod:up` / `prod:down`       | Build and start / stop the production stack (see [Deployment](docs/deployment.md)). |
| `pnpm prod:logs`                   | Follow production stack logs.                                                       |
| `pnpm prod:migrate`                | Apply pending migrations in the production stack.                                   |

## Deployment

Self-host on a VPS or a LAN machine. The images are published on GHCR, so the
installer runs on its own, no checkout needed. It shows a menu when run in a
terminal and asks for the mode, then for the images:

```bash
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash
```

Add flags to skip the prompts, e.g. `| bash -s -- --mode vps` on a server with
domains and a reverse proxy.

The script writes `.env.production` with generated secrets, starts app +
Postgres + MinIO, and installs a systemd unit so the stack comes back after a
reboot. Image installs keep their files in `/opt/terasandi` (root) or
`~/.local/share/terasandi`; `TERASANDI_DIR` overrides that. Open the URL it
prints and create the first account; that account becomes the root admin.

Postgres only reads `POSTGRES_PASSWORD` when its volume is first created. If the
volume exists and `.env.production` is gone, the installer stops: `--adopt`
keeps the data and resets the role password, `--reset` deletes the data first.

`uninstall.sh` reverses it: it stops and removes the unit and the containers. The
volumes, `.env.production`, the generated compose file, and the images are kept
unless you ask for them: `--volumes`, `--env`, `--compose`, `--images`, or
`--purge` for all four. On a terminal it runs a step-by-step wizard instead:
install directory, container runtime, each item, then a summary to confirm. Add
`--dry-run` to see what it would do.

Full guide — HTTPS, reverse proxy, backups, upgrades, troubleshooting:
[docs/deployment.md](docs/deployment.md).

## Project structure

```
src/
  app/
    (app)/          Drive browser, actions, settings, file previews
    (auth)/         Login and first-run onboarding
    api/auth/       Better Auth route handler
  components/       Shared UI, including shadcn/ui primitives
  db/               Drizzle schema and client
  lib/              Auth, storage, files, and helpers
  proxy.ts          Session-aware route guard
drizzle/            SQL migrations
docs/               Deployment guides
```

## License

MIT — see [LICENSE](LICENSE).
