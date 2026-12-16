# Deployment

Terasandi ships as one Next.js container plus Postgres and MinIO. Both supported
setups run the same image; only environment values and the reverse proxy differ.

| Setup             | When to use                            | Browser talks to          |
| ----------------- | -------------------------------------- | ------------------------- |
| LAN / trusted net | Home server, office LAN, no domain     | `http://<host>:3000`      |
| VPS with a domain | Public internet, HTTPS, real hostnames | `https://app.example.com` |

## How it works

```
browser ──▶ app :3000 (Next.js standalone) ──▶ postgres :5432
   │
   └──────▶ MinIO :9000 (presigned uploads and previews, direct)
```

Two rules follow from that diagram:

- The browser uploads and previews files **straight to MinIO**. File bytes never
  pass through the app, so `S3_ENDPOINT` must be a URL client devices can open,
  and it must use the same scheme (`http://` or `https://`) as the app. Browsers
  block an HTTPS page that talks to an HTTP endpoint (mixed content).
- Better Auth issues session cookies for `BETTER_AUTH_URL`. It must be the exact
  public origin users open.

Per-user storage quotas default to 10 GB and admins can change them from the
Dashboard.
Settings also has a Storage settings section for the maximum upload size (1 GB by
default), total server storage capacity (0 means no limit), and the default quota
for new users. Quotas are
ceilings, not reserved disk. Set storage capacity to the usable size of the
MinIO volume, leaving headroom for the OS and database, so uploads are rejected
with a clear error before the physical disk fills.

## Prerequisites

- Docker Engine with the Compose plugin (`docker compose version`)
- 2 vCPU / 2 GB RAM and disk for your files
- `openssl` for secrets
- LAN setup: the host's LAN IP; VPS setup: two DNS records

## Automated install

`install.sh` does steps 1-2 for you: writes `.env.production` with generated
secrets and the right URLs, pulls the published images, starts the stack, and
installs a systemd unit so it comes back after a reboot. No checkout needed:

```bash
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash
```

It opens a menu (LAN or VPS, then build or pull) when run in a terminal. Flags
skip the menu: `--mode lan`, `--mode vps`, `--pull`, `--reset`, `--adopt`. It
keeps an existing `.env.production` unless you pass `--force`. Run as root on a
VPS with Docker; as your own user it installs a user unit and enables lingering.
The manual steps below remain the reference for what it changes.

Image mode (`curl | bash`) keeps its files in a fixed directory:
`/opt/terasandi` as root, `~/.local/share/terasandi` as a normal user.
`TERASANDI_DIR` overrides both. Rerunning from any directory therefore finds the
same `.env.production` and the same volumes.

Postgres reads `POSTGRES_PASSWORD` only when its volume is first created. If the
volume exists and `.env.production` is missing, the installer stops instead of
generating secrets that cannot log in:

- `--adopt` keeps the data and resets the Postgres role password to the new
  `.env.production`.
- `--reset` deletes the containers and volumes first. Irreversible.

On its own, `--force` regenerates the env file only when no Postgres volume
exists; otherwise it needs `--adopt` or `--reset`.

In image mode the script downloads `docker-compose.prod.yml` as
`terasandi-compose.yml` next to `.env.production` and pulls
`ghcr.io/rizkyfauziilmi/terasandi` plus `-migrator`. Set
`TERASANDI_TAG=v1.2.3` in `.env.production` to pin a release instead of `latest`;
the compose file is then downloaded from the same tag. Re-run the script to
apply it. Upgrading is the same command: it keeps `.env.production`, pulls the
selected tag, and runs `compose up -d`, which recreates the containers whose
image changed and runs pending migrations first. Variables added to
`.env.production.example` are not merged into an existing `.env.production`; add
any new required ones by hand.

## Uninstall

`uninstall.sh` mirrors the installer: it stops and disables the systemd unit and
runs `compose down`. Data, env, compose file, and images are kept unless you ask
for them, either with a flag or by answering the per-item prompts on a terminal.

```bash
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/uninstall.sh | bash -s -- --dry-run
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/uninstall.sh | bash
```

| Flag            | Effect                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `--volumes`     | Deletes the Postgres and MinIO volumes. Irreversible.                                               |
| `--env`         | Deletes `.env.production`.                                                                          |
| `--compose`     | Deletes the generated `terasandi-compose.yml`.                                                      |
| `--images`      | Deletes the `ghcr.io/rizkyfauziilmi/terasandi` and `-migrator` images, every tag.                   |
| `--purge`       | Shorthand for all four above, plus the image-mode install directory when both files are gone.       |
| `--keep-<item>` | Keeps an item without asking: `--keep-volumes`, `--keep-env`, `--keep-compose`, `--keep-images`.    |
| `--yes`         | Skips every prompt and keeps whatever was not passed as a flag. Required when there is no terminal. |
| `--dry-run`     | Prints the commands instead of running them.                                                        |

Without a flag, a terminal gets a step-by-step wizard: install directory,
container runtime, one `[y/N]` prompt per item (all defaulting to keep), then a
summary to confirm. Keeping the volumes lets a later `install.sh` pick the same
data back up; deleting them means creating the first account again. `uninstall.sh`
looks in the same fixed install directory as the installer; `TERASANDI_DIR`
overrides it.

## Step 1 — Environment

```bash
cp .env.production.example .env.production
```

### Public URLs

| Variable                      | LAN example                   | VPS example               |
| ----------------------------- | ----------------------------- | ------------------------- |
| `BETTER_AUTH_URL`             | `http://192.168.1.10:3000`    | `https://app.example.com` |
| `S3_ENDPOINT`                 | `http://192.168.1.10:9000`    | `https://s3.example.com`  |
| `APP_BIND`                    | `0.0.0.0`                     | `127.0.0.1`               |
| `MINIO_BIND`                  | `0.0.0.0`                     | `127.0.0.1`               |
| `BETTER_AUTH_TRUSTED_ORIGINS` | empty, or extra LAN hostnames | empty                     |

Use the host's real address, not the example IP, in both `BETTER_AUTH_URL` and
`S3_ENDPOINT`. `DATABASE_URL` keeps host `postgres`; that is the compose service
name, not the machine's `localhost`.

### Secrets

Fill every `change-me` placeholder with a generated secret. Run this once, right
after copying the example; it keeps the paired values in sync
(`DATABASE_URL` = `POSTGRES_PASSWORD`, `S3_SECRET_ACCESS_KEY` =
`MINIO_ROOT_PASSWORD`) and leaves entries you already edited alone:

```bash
PG_PASSWORD=$(openssl rand -hex 24)
MINIO_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -base64 32)

sed -i \
  -e "s|^POSTGRES_PASSWORD=change-me$|POSTGRES_PASSWORD=$PG_PASSWORD|" \
  -e "s|:change-me@|:$PG_PASSWORD@|" \
  -e "s|^MINIO_ROOT_PASSWORD=change-me$|MINIO_ROOT_PASSWORD=$MINIO_PASSWORD|" \
  -e "s|^S3_SECRET_ACCESS_KEY=change-me$|S3_SECRET_ACCESS_KEY=$MINIO_PASSWORD|" \
  -e "s|^BETTER_AUTH_SECRET=change-me$|BETTER_AUTH_SECRET=$AUTH_SECRET|" \
  .env.production
```

Confirm nothing is left (prints `[]`):

```bash
grep -n 'change-me' .env.production || echo '[]'
```

Never commit `.env.production`.

### Changing the Postgres password later

`POSTGRES_PASSWORD` is only read when the Postgres volume is first created,
which means editing `.env.production` afterwards does not change the role. If
the file was regenerated by `install.sh --force` while the volume exists, use
`install.sh --adopt` instead of deleting data: it keeps the volume and sets the
role password to the value in `.env.production`. To do it by hand, no data is
lost:

```bash
set -a; . ./.env.production; set +a
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v pw="$POSTGRES_PASSWORD" <<'SQL'
ALTER USER terasandi WITH PASSWORD :'pw';
SQL
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --force-recreate app migrate
```

Use `ALTER USER <POSTGRES_USER>` if you changed the user name.

## Step 2 — Start the stack

### LAN / trusted network

Keep both bind addresses at `0.0.0.0` (the default), start the stack, and open
the app from any device on the network:

```bash
pnpm prod:up      # docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
pnpm prod:logs
```

`http://<host>:3000` shows onboarding on an empty database. Create the first
account there; it becomes the root admin. After that, sign-up stays closed and
admins create the remaining accounts from the Dashboard.

Add every origin used to reach the app (`http://192.168.1.10:3000`,
`http://terasandi.local:3000`, ...) to `BETTER_AUTH_TRUSTED_ORIGINS`, otherwise
sign-in from that origin is rejected.

For LAN-only access, keep MinIO's ports out of the public internet: expose the
host inside the LAN only, or firewall `3000` and `9000` to LAN ranges.

### VPS with a domain and HTTPS

Point two DNS `A` records at the server, one for the app and one for storage:

```
app.example.com  -> 203.0.113.10
s3.example.com   -> 203.0.113.10
```

MinIO needs its own hostname (or a dedicated port) because presigned URLs are
signed for `S3_ENDPOINT`. Routing both hostnames to the same container port does
not work.

Set `APP_BIND=127.0.0.1`, `MINIO_BIND=127.0.0.1`, and the HTTPS URLs from the
table above, then start the stack:

```bash
pnpm prod:up
```

Only the reverse proxy should be reachable from the internet. Ports `3000` and
`9000` stay bound to loopback; the MinIO console (`9001`) is loopback-only by
default. Open only `80` and `443` in the firewall.

#### Caddy (recommended)

Automatic certificates, streaming enabled by default:

```
app.example.com {
	reverse_proxy 127.0.0.1:3000
}

s3.example.com {
	request_body {
		max_size 1GB
	}
	reverse_proxy 127.0.0.1:9000
}
```

Raise `max_size` above the maximum upload size configured in Storage settings
(1 GB by default).

#### nginx

Disable response buffering for the app (it blocks Next.js streaming even though
the app already sends `X-Accel-Buffering: no`) and raise the body limit for
storage:

```nginx
server {
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }
}

server {
    server_name s3.example.com;

    client_max_body_size 1g;

    location / {
        proxy_pass http://127.0.0.1:9000;
        proxy_set_header Host $host;
    }
}
```

## Operations

| Command             | Does                                            |
| ------------------- | ----------------------------------------------- |
| `pnpm prod:up`      | Build images, run migrations, start everything. |
| `pnpm prod:logs`    | Follow app logs.                                |
| `pnpm prod:migrate` | Apply migrations manually (one-shot container). |
| `pnpm prod:down`    | Stop the stack; volumes are kept.               |

`migrate` runs automatically before the app on every `prod:up`, and the app only
starts once migrations exit successfully.

Health and status:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl http://127.0.0.1:3000/api/health   # {"status":"ok"} when Postgres answers
```

To reset a lost admin password or inspect data, use `docker compose ... exec
postgres psql -U <POSTGRES_USER> -d <POSTGRES_DB>`.

### Upgrades

Installed with `install.sh` (published images):

```bash
curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash
```

Run it from the directory that holds `.env.production`. It keeps the env file,
downloads the current compose file, pulls `TERASANDI_TAG` (default `latest`), and
runs `compose up -d`, which recreates the containers whose image changed after
`migrate` exits. Pin a release with `TERASANDI_TAG=v1.2.3` in `.env.production`
and rerun the same command; revert by changing the tag back.

Running from a checkout instead:

```bash
git pull
pnpm prod:up
docker image prune -f
```

The new container serves the new build ID; clients reload on their next
navigation.

### Backups

Database rows and stored objects are separate, so back up both and from the same
point in time:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > terasandi.sql

docker run --rm -v terasandi-prod_minio-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/minio-data.tar.gz -C /data .
```

Volumes are project-scoped (`terasandi-prod_postgres-data`,
`terasandi-prod_minio-data`) so they never collide with the dev stack.

## Troubleshooting

| Symptom                                        | Cause and fix                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm prod:up` asks for a missing variable     | `.env.production` missing or a `:?` variable is unset; check the error name.                                               |
| Health endpoint returns 503                    | Postgres down or `DATABASE_URL` wrong; `DATABASE_URL` host must be `postgres`.                                             |
| `28P01 password authentication failed`         | Volume was initialized with an older `POSTGRES_PASSWORD`. Run the `ALTER USER` block in step 1.                            |
| `migrate` exits: relation already exists       | The database was created with `db:push` (no migration history). Start `migrate` on an empty database.                      |
| `BetterAuthError: default secret` at runtime   | `BETTER_AUTH_SECRET` not loaded; confirm it is in `.env.production`.                                                       |
| Build log warns about the default secret       | Harmless at image build time; the server reads the real secret at runtime.                                                 |
| Sign-in works on one URL, rejected on another  | Add that origin to `BETTER_AUTH_TRUSTED_ORIGINS`.                                                                          |
| `Invalid origin: http://<ip>:3000` in logs     | `BETTER_AUTH_URL` still holds the example IP or another hostname. Set it to the origin clients use, then recreate the app. |
| Session lost after reload on HTTPS             | `BETTER_AUTH_URL` must be the `https://` origin; cookies follow that scheme.                                               |
| Uploads fail with a network error              | `S3_ENDPOINT` not reachable from the browser, wrong scheme, or CORS blocked.                                               |
| Mixed content errors in the console            | App is HTTPS but `S3_ENDPOINT` is HTTP; give MinIO TLS too.                                                                |
| `413` on large uploads behind a proxy          | Raise the body limit on the storage hostname (`request_body` / `client_max_body_size`).                                    |
| Image build fails without internet             | `next/font/google` downloads fonts during `next build`; build with network, or switch to local fonts.                      |
| MinIO console unreachable from another machine | Intentional: `9001` is published on `127.0.0.1` only. Use an SSH tunnel.                                                   |

## Security notes

- Change every default credential. The example file uses `change-me` for a
  reason.
- Keep the MinIO console on loopback and expose only `80`/`443` on a VPS.
- Restrict `S3_CORS_ALLOW_ORIGIN` to the app origin when the endpoint is public.
- Presigned URLs are bearer tokens for a single object and expire (10 minutes
  for uploads, 1 hour for reads). Do not log them.
- Rotate `BETTER_AUTH_SECRET` only by signing everyone out; existing sessions
  become invalid.
- Treat the SQL dump and the MinIO archive as sensitive data.
- The app and `migrate` containers run with `no-new-privileges`, no Linux
  capabilities, and as a non-root user. Postgres and MinIO keep their upstream
  defaults.
- Every service rotates its logs (`json-file`, 3 files of 10 MB), so a busy host
  cannot fill its disk with logs.
