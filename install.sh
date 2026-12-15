#!/usr/bin/env bash
# Install Terasandi on a VPS or a LAN host.
#
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash -s -- --mode lan
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash -s -- --mode vps
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash -s -- --pull
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash -s -- --adopt
#   curl -fsSL https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/main/install.sh | bash -s -- --reset
#
# Creates .env.production in a fixed install directory, starts the stack, and
# installs a systemd unit so the stack comes back after a reboot. Inside the
# repo it builds the images; on its own (curl | bash) it pulls the published
# ghcr.io images.
#
# Existing data is never given new secrets by accident: when the Postgres volume
# exists but .env.production is gone, the script stops. --adopt keeps the data
# and resets the Postgres role password to the new .env.production; --reset
# deletes the containers and volumes first.
set -euo pipefail

# When run from a file inside the repo, work from there. When piped, image mode
# installs into its own fixed directory; see INSTALL_DIR below.
SELF_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SELF_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
  if [ -f "$SELF_DIR/Dockerfile" ]; then
    cd "$SELF_DIR"
  fi
fi

MODE=""
FORCE=0
FORCE_PULL=0
RESET=0
ADOPT=0
INTERACTIVE=0
ENV_FILE=.env.production
UNIT_NAME=terasandi
INSTALL_DIR=""

usage() {
  sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --mode) MODE="${2:-}"; shift 2 ;;
    --mode=*) MODE="${1#*=}"; shift ;;
    --force) FORCE=1; shift ;;
    --pull) FORCE_PULL=1; shift ;;
    --reset) RESET=1; shift ;;
    --adopt) ADOPT=1; shift ;;
    -h|--help) usage 0 ;;
    *) echo "unknown argument: $1" >&2; usage 1 ;;
  esac
done

log() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

if [ "$RESET" -eq 1 ] && [ "$ADOPT" -eq 1 ]; then
  die "--reset deletes the data, so it cannot be combined with --adopt"
fi

# stdin is the script itself when piped (curl | bash), so prompts read the
# terminal directly. Without one, the installer must be non-interactive.
HAS_TTY=0
if (exec </dev/tty) 2>/dev/null; then HAS_TTY=1; fi

ask() {
  printf '%b' "$2"
  if [ "$HAS_TTY" -eq 1 ]; then
    IFS= read -r "$1" </dev/tty
  else
    IFS= read -r "$1"
  fi
}

if [ -z "$MODE" ]; then
  [ "$HAS_TTY" -eq 1 ] || die "--mode is required without a terminal (lan or vps)"
  INTERACTIVE=1
  printf 'Terasandi install\n\n'
  printf '  1) LAN  - this machine on your local network (auto-detects its IP)\n'
  printf '  2) VPS  - public server with domains and HTTPS\n'
  printf '  3) Quit\n\n'
  ask CHOICE 'Choose [1-3]: '
  case "$CHOICE" in
    1) MODE=lan ;;
    2) MODE=vps ;;
    3|q|Q) exit 0 ;;
    *) echo "invalid choice: $CHOICE" >&2; exit 1 ;;
  esac
fi

case "$MODE" in
  lan|vps) ;;
  *) echo "--mode must be lan or vps" >&2; exit 1 ;;
esac

# --- preflight -------------------------------------------------------------

for bin in openssl; do
  command -v "$bin" >/dev/null || die "$bin not found"
done

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v podman-compose >/dev/null; then
  COMPOSE=(podman-compose)
else
  die "need Docker with the compose plugin, or podman-compose"
fi

# Compose names the Postgres volume after the project, so the name is stable.
VOLUME_NAME=terasandi-prod_postgres-data
volume_exists() {
  case "${COMPOSE[0]}" in
    docker) docker volume inspect "$VOLUME_NAME" >/dev/null 2>&1 ;;
    *) podman volume inspect "$VOLUME_NAME" >/dev/null 2>&1 ;;
  esac
}

# Source mode can build from this checkout; image mode pulls the published images.
if [ -f Dockerfile ] && [ -f docker-compose.prod.yml ]; then
  SOURCE=1
  INSTALL_DIR=$(pwd)
  COMPOSE_FILE=docker-compose.prod.yml
  if [ "$FORCE_PULL" -eq 1 ]; then
    ACTION=pull
  elif [ "$INTERACTIVE" -eq 1 ]; then
    printf '\nHow should the images be obtained?\n\n'
    printf '  1) Build from this checkout\n'
    printf '  2) Pull published ghcr.io images\n\n'
    ask CHOICE 'Choose [1-2] (default 1): '
    case "$CHOICE" in
      2) ACTION=pull ;;
      *) ACTION=build ;;
    esac
  else
    ACTION=build
  fi
else
  SOURCE=0
  ACTION=pull
  COMPOSE_FILE=terasandi-compose.yml
  # Fixed directory, so a rerun from another cwd finds the same env and volume.
  if [ "$(id -u)" -eq 0 ]; then
    INSTALL_DIR=${TERASANDI_DIR:-/opt/terasandi}
  else
    INSTALL_DIR=${TERASANDI_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/terasandi}
  fi
  mkdir -p "$INSTALL_DIR"
  cd "$INSTALL_DIR"
  log "install directory $INSTALL_DIR"
fi

# Rootless podman needs lingering for a user unit to start at boot.
if [ "$(id -u)" -eq 0 ]; then
  UNIT_DIR=/etc/systemd/system
  UNIT_TARGET=multi-user.target
  SYSTEMCTL=(systemctl)
else
  UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
  UNIT_TARGET=default.target
  SYSTEMCTL=(systemctl --user)
fi

# --- environment -----------------------------------------------------------

if [ -f "$ENV_FILE" ] && [ "$FORCE" -ne 1 ]; then
  log "keeping existing $ENV_FILE (use --force to regenerate)"
else
  # Fresh secrets against an existing volume lock the user out of their data,
  # because Postgres keeps the role from the first initialization.
  if volume_exists; then
    if [ "$RESET" -eq 1 ]; then
      log "existing Postgres volume found; --reset will delete it"
    elif [ "$ADOPT" -eq 1 ]; then
      log "existing Postgres volume found; --adopt keeps the data and resets the role password"
    else
      die "found Postgres volume $VOLUME_NAME; refusing to generate new secrets in $ENV_FILE. Restore the file, or rerun with --adopt (keep data) or --reset (delete data)"
    fi
  fi
  if [ "$MODE" = lan ]; then
    HOST_IP=$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}')
    [ -n "${HOST_IP:-}" ] || HOST_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
    [ -n "${HOST_IP:-}" ] || die "could not detect this host's IP; use --mode vps with a domain"
    APP_URL="http://$HOST_IP:3000"
    S3_URL="http://$HOST_IP:9000"
    APP_BIND=0.0.0.0
    MINIO_BIND=0.0.0.0
    log "LAN mode, host $HOST_IP"
  else
    [ "$HAS_TTY" -eq 1 ] || die "VPS mode needs a terminal to ask for hostnames"
    ask APP_HOST 'App hostname (e.g. app.example.com): '
    ask S3_HOST 'Storage hostname (e.g. s3.example.com): '
    [ -n "$APP_HOST" ] && [ -n "$S3_HOST" ] || die "both hostnames are required"
    APP_URL="https://$APP_HOST"
    S3_URL="https://$S3_HOST"
    # Reverse proxy terminates TLS; nothing binds to the public interface.
    APP_BIND=127.0.0.1
    MINIO_BIND=127.0.0.1
    log "VPS mode, app $APP_URL, storage $S3_URL"
  fi

  PG_PASSWORD=$(openssl rand -hex 24)
  MINIO_PASSWORD=$(openssl rand -hex 24)
  AUTH_SECRET=$(openssl rand -base64 32)

  if [ -f .env.production.example ]; then
    cp .env.production.example "$ENV_FILE"
    sed -i \
      -e "s|^POSTGRES_PASSWORD=change-me$|POSTGRES_PASSWORD=$PG_PASSWORD|" \
      -e "s|:change-me@|:$PG_PASSWORD@|" \
      -e "s|^MINIO_ROOT_PASSWORD=change-me$|MINIO_ROOT_PASSWORD=$MINIO_PASSWORD|" \
      -e "s|^S3_SECRET_ACCESS_KEY=change-me$|S3_SECRET_ACCESS_KEY=$MINIO_PASSWORD|" \
      -e "s|^BETTER_AUTH_SECRET=change-me$|BETTER_AUTH_SECRET=$AUTH_SECRET|" \
      -e "s|^BETTER_AUTH_URL=.*$|BETTER_AUTH_URL=$APP_URL|" \
      -e "s|^S3_ENDPOINT=.*$|S3_ENDPOINT=$S3_URL|" \
      -e "s|^APP_BIND=.*$|APP_BIND=$APP_BIND|" \
      -e "s|^MINIO_BIND=.*$|MINIO_BIND=$MINIO_BIND|" \
      "$ENV_FILE"
  else
    cat >"$ENV_FILE" <<ENV
# Generated by install.sh. Keep out of git.
POSTGRES_USER=terasandi
POSTGRES_PASSWORD=$PG_PASSWORD
POSTGRES_DB=terasandi

APP_PORT=3000
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001
APP_BIND=$APP_BIND
MINIO_BIND=$MINIO_BIND

DATABASE_URL=postgresql://terasandi:$PG_PASSWORD@postgres:5432/terasandi
REDIS_URL=redis://redis:6379
BETTER_AUTH_URL=$APP_URL
BETTER_AUTH_SECRET=$AUTH_SECRET
BETTER_AUTH_TRUSTED_ORIGINS=

MINIO_ROOT_USER=terasandi
MINIO_ROOT_PASSWORD=$MINIO_PASSWORD
S3_ACCESS_KEY_ID=terasandi
S3_SECRET_ACCESS_KEY=$MINIO_PASSWORD
S3_ENDPOINT=$S3_URL
S3_REGION=us-east-1
S3_BUCKET=terasandi
S3_FORCE_PATH_STYLE=true
S3_CORS_ALLOW_ORIGIN=*

FILE_MAX_SIZE_MB=1000
ENV
  fi

  chmod 600 "$ENV_FILE"
  log "wrote $ENV_FILE"
fi

set -a
# shellcheck disable=SC1090
. "./$ENV_FILE"
set +a

if grep -v '^#' "$ENV_FILE" | grep -q 'change-me'; then
  die "$ENV_FILE still has change-me values; fix them or rerun with --force"
fi

APP_PORT="${APP_PORT:-3000}"
IMAGE_REF=ghcr.io/rizkyfauziilmi/terasandi:${TERASANDI_TAG:-latest}

# --- compose file ----------------------------------------------------------

if [ "$SOURCE" -eq 0 ]; then
  # One source of truth: download the compose file the repo ships instead of
  # keeping a near-copy here that drifts. A pinned TERASANDI_TAG also pins the
  # compose file to the same release as the images.
  COMPOSE_REF=main
  case "${TERASANDI_TAG:-}" in
    ""|latest) ;;
    v*) COMPOSE_REF=$TERASANDI_TAG ;;
    *) echo "warning: TERASANDI_TAG=$TERASANDI_TAG has no leading v; using main for the compose file" >&2 ;;
  esac
  COMPOSE_URL="https://raw.githubusercontent.com/rizkyfauziilmi/terasandi/$COMPOSE_REF/docker-compose.prod.yml"
  log "downloading $COMPOSE_FILE from $COMPOSE_REF"
  if command -v curl >/dev/null; then
    FETCH=(curl -fsSL "$COMPOSE_URL" -o "$COMPOSE_FILE.tmp")
  elif command -v wget >/dev/null; then
    FETCH=(wget -qO "$COMPOSE_FILE.tmp" "$COMPOSE_URL")
  else
    die "need curl or wget to download $COMPOSE_FILE"
  fi
  "${FETCH[@]}" || die "could not download $COMPOSE_URL"
  [ -s "$COMPOSE_FILE.tmp" ] || die "downloaded $COMPOSE_URL is empty"
  mv "$COMPOSE_FILE.tmp" "$COMPOSE_FILE"
fi

if [ "$INTERACTIVE" -eq 1 ]; then
  printf '\nAbout to install:\n'
  printf '  mode:     %s\n' "$MODE"
  printf '  images:   %s\n' "$ACTION"
  printf '  files:    %s, %s\n' "$(pwd)/$COMPOSE_FILE" "$(pwd)/$ENV_FILE"
  printf '  autostart: %s\n' "$UNIT_NAME.service"
  ask ANSWER '\nProceed? [Y/n] '
  case "$ANSWER" in
    n|N|no|NO) exit 0 ;;
  esac
fi

if [ "$RESET" -eq 1 ]; then
  log "deleting existing containers and volumes (--reset)"
  "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" down -v || true
fi

if [ "$ADOPT" -eq 1 ]; then
  log "resetting the Postgres role password to match $ENV_FILE"
  "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d postgres
  READY=0
  for _ in $(seq 1 60); do
    # Check TCP: the image's temporary init server only listens on the socket,
    # so a socket check can pass before the real server owns the data directory.
    if "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T postgres \
      pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      READY=1
      break
    fi
    sleep 1
  done
  [ "$READY" -eq 1 ] || die "postgres did not become ready for --adopt"
  # The image trusts local socket connections, so no password is needed here.
  "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T postgres \
    psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -v uname="$POSTGRES_USER" -v pw="${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in $ENV_FILE}" <<'SQL'
ALTER USER :"uname" WITH PASSWORD :'pw';
SQL
fi

# --- start -----------------------------------------------------------------

if [ "$ACTION" = build ]; then
  log "building images"
  "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" build
else
  log "pulling $IMAGE_REF"
  "${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull || die "pull failed; the ghcr.io images must be public or you must run docker login ghcr.io"
fi

# Apply the new images now. The unit below is already active on a rerun, so
# `systemctl enable --now` would leave the old containers running.
log "starting the stack"
"${COMPOSE[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --no-build

log "installing systemd unit $UNIT_DIR/$UNIT_NAME.service"
mkdir -p "$UNIT_DIR"
cat >"$UNIT_DIR/$UNIT_NAME.service" <<EOF
[Unit]
Description=Terasandi (postgres, minio, migrate, app)
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$(pwd)
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=$(command -v "${COMPOSE[0]}") ${COMPOSE[*]:1} --env-file $ENV_FILE -f $COMPOSE_FILE up -d --no-build
ExecStop=$(command -v "${COMPOSE[0]}") ${COMPOSE[*]:1} --env-file $ENV_FILE -f $COMPOSE_FILE down
TimeoutStartSec=300

[Install]
WantedBy=$UNIT_TARGET
EOF

if [ "$(id -u)" -ne 0 ]; then
  loginctl enable-linger "$USER" 2>/dev/null || echo "warning: could not enable lingering; the stack will not start before login"
fi

"${SYSTEMCTL[@]}" daemon-reload
"${SYSTEMCTL[@]}" enable --now "$UNIT_NAME.service"

# --- verify ----------------------------------------------------------------

log "waiting for the app on http://127.0.0.1:$APP_PORT"
if command -v curl >/dev/null; then
  for _ in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; then
      READY=1
      break
    fi
    sleep 2
  done
  [ "${READY:-0}" -eq 1 ] || die "app did not become healthy; see ${COMPOSE[*]} --env-file $ENV_FILE -f $COMPOSE_FILE logs"
  log "healthy"
fi

printf '\nInstalled.\n\n'
printf '  Open:        %s\n' "$BETTER_AUTH_URL"
printf '  First run:   create the first account there; it becomes the root admin.\n'
printf '  Autostart:   %s (%s)\n' "$UNIT_NAME.service" "${SYSTEMCTL[*]}"
printf '  Files:       %s, %s\n' "$(pwd)/$COMPOSE_FILE" "$(pwd)/$ENV_FILE"
printf '  Logs:        %s --env-file %s -f %s logs -f\n' "${COMPOSE[*]}" "$ENV_FILE" "$COMPOSE_FILE"
printf '  Stop:        %s --env-file %s -f %s down\n' "${COMPOSE[*]}" "$ENV_FILE" "$COMPOSE_FILE"
printf '  Storage URL: %s (must stay reachable from client browsers)\n' "$S3_ENDPOINT"
