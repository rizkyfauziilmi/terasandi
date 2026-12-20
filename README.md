<div align="center">

# Terasandi

**Your files. Your control.**

<img src="docs/screenshot.png" alt="Terasandi web app showing the My drive view with uploaded files" width="720">

</div>

<p align="center">
<a href="#requirements"><img src="https://img.shields.io/badge/platform-self--hosted%20%7C%20Docker-4B5563?style=flat-square" alt="Platform"></a>
<a href="https://nextjs.org"><img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-8250DF?style=flat-square" alt="License"></a>
<a href="https://github.com/rizkyfauziilmi/terasandi/actions/workflows/ci.yml"><img src="https://github.com/rizkyfauziilmi/terasandi/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
Terasandi is a self-hosted file storage app — a private alternative to Google Drive, OneDrive, and Dropbox. It runs on your own server, stores files in S3-compatible object storage, and keeps account management in your hands.
</p>

> Terasandi runs in the browser on your own server; there is no mobile or desktop app. Public sign-up is disabled — the first account created on an empty database becomes the root admin.

## Table of contents

- [At a glance](#at-a-glance)
- [Features](#features)
- [Installation](#installation)
- [Try it locally](#try-it-locally)
- [Development commands](#development-commands)
- [Settings](#settings)
- [How it works](#how-it-works)
- [Environment variables](#environment-variables)
- [Privacy and security](#privacy-and-security)
- [Contributing](#contributing)
- [License](#license)

## At a glance

- **Private by default:** no public sign-up, no analytics, no telemetry, no third-party accounts.
- **Self-hosted:** one Next.js app container plus Postgres, MinIO, and Redis on your own machine or VPS.
- **Direct uploads:** the browser talks straight to S3-compatible storage through presigned URLs; file bytes never pass through the app.
- **Yours to manage:** admin dashboard for users, roles, bans, sessions, and per-user storage quotas.
- **Comfortable to use:** drag-and-drop uploads, in-browser previews, sharing links, trash with restore, and light and dark themes.

## Features

- 🗂️ **Drive browser** — nested folders, global search, multi-select, move, rename, trash, restore, drag-and-drop, and download files or folders as ZIP archives.
- 📤 **Drag-and-drop uploads** — drop files or OS folders on the page, onto a folder row, or in the upload dialog. Nested folder structure is preserved, with per-file progress, retries, and configurable size limits.
- 👁️ **In-browser previews** — images, video, audio, PDFs, and text files. Markdown gets a rendered preview with a source toggle, and code gets syntax highlighting.
- 🔗 **Sharing links** — create public links, set an expiry, add a password, and revoke access from the Shared page.
- ⭐ **Recent, starred, and shared views** — jump back to recent files, keep favorites handy, and manage active share links.
- 🗑️ **Trash with restore** — deleting moves files to trash first; restore them or delete permanently.
- 🔐 **Private accounts** — email or username sign-in; public sign-up is disabled.
- 🧭 **First-run onboarding and tour** — the first account becomes the root admin, and a replayable spotlight tour walks through the main areas.
- 👥 **User management** — admins create users, change roles, ban or unban, impersonate, inspect and revoke sessions, remove access, and adjust storage quotas from the Dashboard. The root admin cannot be demoted, banned, impersonated, or removed.
- 💾 **Storage settings** — admins set the maximum upload size, total server capacity, and default new-user quota from Settings without editing `.env`.
- ☁️ **S3-compatible storage** — uploads and downloads go directly from the browser to storage through presigned URLs.
- 👤 **Profile settings** — update name, username, and profile photo. Avatars are stored in S3/MinIO and served through presigned URLs.
- 🌗 **Light and dark themes** — light, dark, or follow the system.

## Installation

Self-host on a VPS or a LAN machine. Images are published on GHCR, so the installer runs on its own without a checkout:

```bash
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash
```

It shows a menu in a terminal and asks for the mode and image source. Add flags to skip prompts, e.g. `| bash -s -- --mode vps`.

| Setup             | When to use                            | Browser talks to          |
| ----------------- | -------------------------------------- | ------------------------- |
| LAN / trusted net | Home server, office LAN, no domain     | `http://<host>:3000`      |
| VPS with a domain | Public internet, HTTPS, real hostnames | `https://app.example.com` |

The script writes `.env.production` with generated secrets, starts app + Postgres + MinIO, and installs a systemd unit so the stack returns after reboot. Image installs keep files in `/opt/terasandi` (root) or `~/.local/share/terasandi`; `TERASANDI_DIR` overrides that. Open the printed URL and create the first account; that account becomes the root admin.

`uninstall.sh` reverses the install by stopping and removing the unit and containers. Volumes, `.env.production`, the generated compose file, and images are kept unless requested: `--volumes`, `--env`, `--compose`, `--images`, or `--purge` for all four. Add `--dry-run` to preview actions.

Full guide — HTTPS, reverse proxy, backups, upgrades, manual setup, troubleshooting: [docs/deployment.md](docs/deployment.md).

## Try it locally

### Requirements

- [Node.js](https://nodejs.org) 20.9 or newer
- [pnpm](https://pnpm.io/installation) 12 (`corepack enable`)
- Docker with Compose for Postgres, MinIO, and Redis

### Run the app

```bash
git clone https://github.com/rizkyfauziilmi/terasandi.git
cd terasandi
pnpm install
cp .env.example .env
```

Set `BETTER_AUTH_SECRET` in `.env` (`openssl rand -base64 32`). The default Postgres, MinIO, and Redis values in `.env.example` work for local development.

```bash
pnpm db:up
pnpm storage:up
pnpm redis:up
pnpm db:push
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). With an empty database you land on onboarding, where you create the first admin account. Use `pnpm db:migrate` instead of `pnpm db:push` for a migration-tracked database.

```bash
pnpm test       # unit + integration
pnpm test:e2e   # Playwright; install the browser once with
                # pnpm exec playwright install chromium
```

Integration and e2e create `terasandi_test` and `terasandi_e2e` from `DATABASE_URL` and apply migrations, so the Postgres container must be running. E2E builds the app and serves it on port 3100.

## Development commands

| Command                            | Purpose                                                                             |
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
| `pnpm db:logs`                     | Follow Postgres logs.                                                               |
| `pnpm db:generate`                 | Generate a Drizzle migration from the schema.                                       |
| `pnpm db:migrate`                  | Apply pending migrations.                                                           |
| `pnpm db:push`                     | Push the schema directly. Local throwaway databases only; records no history.       |
| `pnpm db:reset`                    | Recreate the Postgres volume and apply migrations.                                  |
| `pnpm db:studio`                   | Open Drizzle Studio.                                                                |
| `pnpm redis:up` / `redis:down`     | Start / stop the Redis container.                                                   |
| `pnpm redis:logs`                  | Follow Redis logs.                                                                  |
| `pnpm storage:up` / `storage:down` | Start / stop the MinIO container.                                                   |
| `pnpm storage:logs`                | Follow MinIO logs.                                                                  |
| `pnpm docker:up` / `docker:down`   | Start / stop the whole compose stack.                                               |
| `pnpm docker:reset`                | Recreate all compose volumes and apply migrations.                                  |
| `pnpm docker:logs`                 | Follow logs from the compose stack.                                                 |
| `pnpm prod:up` / `prod:down`       | Build and start / stop the production stack (see [Deployment](docs/deployment.md)). |
| `pnpm prod:logs`                   | Follow production stack logs.                                                       |
| `pnpm prod:migrate`                | Apply pending migrations in the production stack.                                   |

## Settings

Settings has a personal section for every user and an admin section for server-wide options. App settings are cached in Redis when available; if Redis is down, reads fall back to Postgres and rate limits fail open.

| Setting                 | Default           | Notes                                                                   |
| ----------------------- | ----------------- | ----------------------------------------------------------------------- |
| Profile                 | —                 | Display name, username, and profile photo stored in S3/MinIO.           |
| Theme                   | System            | Light, dark, or follow the system, per device.                          |
| Parallel uploads        | 4                 | Number of files uploaded at once.                                       |
| Max upload size         | 1 GB              | Per-file upload limit, set by admins in Storage settings.               |
| Server storage capacity | 0 (no limit)      | Total storage ceiling for the server, set by admins.                    |
| Default new-user quota  | 10 GB             | Starting quota for new users, set by admins.                            |
| Per-user quota          | 10 GB             | Changed per user from the Dashboard; quotas are ceilings, not reserved. |
| Sign-in                 | Email or username | Public sign-up is disabled; admins create users from the Dashboard.     |
| Root admin              | First account     | Cannot be demoted, banned, impersonated, or removed.                    |

Admins manage users from the Dashboard: create users, change roles, ban or unban, impersonate, view and revoke sessions, remove access, and adjust storage quotas. The Dashboard also shows storage usage and lets admins set the max upload size and total capacity.

## How it works

```
browser ──▶ app :3000 (Next.js standalone) ──▶ postgres :5432
   │
   └──────▶ MinIO :9000 (presigned uploads and previews, direct)
```

Two rules follow from that diagram:

- The browser uploads and previews files **straight to MinIO**. File bytes never pass through the app, so `S3_ENDPOINT` must be a URL client devices can open, and it must use the same scheme (`http://` or `https://`) as the app. Browsers block an HTTPS page that talks to an HTTP endpoint (mixed content).
- Better Auth issues session cookies for `BETTER_AUTH_URL`. It must be the exact public origin users open.

Share page views and password attempts are rate-limited in Redis. App settings are cached under `settings:app` and invalidated on update. Database cascades do not delete S3 objects; removing a user deletes their stored objects through the auth hook.

## Environment variables

All variables live in `.env`; `.env.example` documents the full set.

| Variable                                    | Purpose                                                               |
| ------------------------------------------- | --------------------------------------------------------------------- |
| `DATABASE_URL`                              | PostgreSQL connection string.                                         |
| `REDIS_URL`                                 | Redis connection string for rate limits and settings cache.           |
| `BETTER_AUTH_URL`                           | Public origin of the app; also determines whether cookies are secure. |
| `BETTER_AUTH_SECRET`                        | Signing secret for sessions. Required outside local defaults.         |
| `BETTER_AUTH_TRUSTED_ORIGINS`               | Extra origins allowed to call the auth API, comma separated.          |
| `DEV_ORIGINS`                               | Extra dev-server hostnames allowed to load assets (development only). |
| `S3_ENDPOINT`                               | Storage URL reachable **by the browser** (presigned URLs use it).     |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Storage credentials.                                                  |
| `S3_BUCKET`                                 | Bucket name; created on first upload.                                 |
| `S3_REGION`, `S3_FORCE_PATH_STYLE`          | S3 client options (defaults suit MinIO).                              |
| `POSTGRES_*`, `MINIO_*`, `REDIS_PORT`       | Local Docker Compose service settings.                                |

## Privacy and security

- Terasandi has no analytics, telemetry, or third-party accounts.
- Public sign-up is disabled. Only admins can create accounts, and the first account is the root admin with built-in removal and demotion guards.
- File bytes never pass through the app server: uploads and downloads use presigned URLs signed for a size limit and short expiry.
- Share links can be password-protected, expire, and be revoked at any time. Share page views and password attempts are rate-limited in Redis.
- Objects are keyed by user id and file id, and removing a user deletes their stored objects.
- Every mutation is validated on the client with Zod and again in the Server Action.

## Contributing

Bug reports, UI improvements, and self-hosting fixes are welcome. For larger changes, open an issue first to discuss the approach.

Before opening a pull request, run:

```bash
pnpm check
pnpm test
```

Update affected unit, integration, and end-to-end tests in the same change, and run the matching suite. Keep changes focused and describe what changed and why in the pull request.

## License

MIT — see [LICENSE](LICENSE).

---

<p align="center">Self-hosted file storage that stays yours.</p>
