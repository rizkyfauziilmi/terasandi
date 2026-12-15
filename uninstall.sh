#!/usr/bin/env bash
# Remove a Terasandi install made by install.sh.
#
#   bash uninstall.sh             # stop the stack, keep data and .env.production
#   bash uninstall.sh --purge     # also delete volumes, files, and the install directory
#   bash uninstall.sh --dry-run   # print what would run, change nothing
#   bash uninstall.sh --yes       # skip the confirmation (required without a terminal)
#
# Image installs live in /opt/terasandi (root) or ~/.local/share/terasandi;
# TERASANDI_DIR overrides both. Without --purge the Postgres and MinIO volumes
# survive, so a later install.sh picks the same data back up.
set -euo pipefail

# When run from a file inside the repo, work from there. When piped, find the
# fixed install directory that image mode uses.
SELF_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SELF_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
  if [ -f "$SELF_DIR/Dockerfile" ]; then
    cd "$SELF_DIR"
  fi
fi

PURGE=0
ASSUME_YES=0
DRY=0
ENV_FILE=.env.production
UNIT_NAME=terasandi
INSTALL_DIR=""

usage() {
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --purge) PURGE=1; shift ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) usage 0 ;;
    *) echo "unknown argument: $1" >&2; usage 1 ;;
  esac
done

log() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
run() {
  if [ "$DRY" -eq 1 ]; then
    printf '+ %s\n' "$*"
  else
    "$@"
  fi
}

# stdin is the script itself when piped (curl | bash), so prompts read the
# terminal directly.
HAS_TTY=0
if (exec </dev/tty) 2>/dev/null; then HAS_TTY=1; fi

if [ "$(id -u)" -eq 0 ]; then
  UNIT_DIR=/etc/systemd/system
  SYSTEMCTL=(systemctl)
  DEFAULT_INSTALL_DIR=/opt/terasandi
else
  UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
  SYSTEMCTL=(systemctl --user)
  DEFAULT_INSTALL_DIR=${XDG_DATA_HOME:-$HOME/.local/share}/terasandi
fi
UNIT_FILE="$UNIT_DIR/$UNIT_NAME.service"

# Image mode keeps its files in a fixed directory. Old installs left them in the
# directory the installer ran from, so fall back to the current directory.
IMAGE_MODE=1
if [ -n "$SELF_DIR" ] && [ -f "$SELF_DIR/Dockerfile" ]; then
  IMAGE_MODE=0
  INSTALL_DIR=$(pwd)
elif [ -d "${TERASANDI_DIR:-$DEFAULT_INSTALL_DIR}" ] &&
  { [ -f "${TERASANDI_DIR:-$DEFAULT_INSTALL_DIR}/terasandi-compose.yml" ] ||
    [ -f "${TERASANDI_DIR:-$DEFAULT_INSTALL_DIR}/.env.production" ]; }; then
  INSTALL_DIR=${TERASANDI_DIR:-$DEFAULT_INSTALL_DIR}
  cd "$INSTALL_DIR"
else
  INSTALL_DIR=$(pwd)
fi

COMPOSE=()
if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v podman-compose >/dev/null; then
  COMPOSE=(podman-compose)
fi

if [ -f terasandi-compose.yml ]; then
  COMPOSE_FILE=terasandi-compose.yml
elif [ -f docker-compose.prod.yml ]; then
  COMPOSE_FILE=docker-compose.prod.yml
  IMAGE_MODE=0
else
  COMPOSE_FILE=""
  IMAGE_MODE=0
fi

# --- plan ------------------------------------------------------------------

printf 'This removes the Terasandi install in %s:\n\n' "$INSTALL_DIR"
printf '  unit:   %s\n' "$UNIT_FILE"
if [ -n "$COMPOSE_FILE" ]; then
  printf '  stack:  %s\n' "$COMPOSE_FILE"
else
  printf '  stack:  no compose file found, containers are left alone\n'
fi
if [ "$PURGE" -eq 1 ]; then
  printf '  data:   DELETED (Postgres and MinIO volumes, %s)\n' "$ENV_FILE"
else
  printf '  data:   kept (Postgres and MinIO volumes, %s)\n' "$ENV_FILE"
fi
printf '\n'

if [ "$ASSUME_YES" -ne 1 ]; then
  [ "$HAS_TTY" -eq 1 ] || die "no terminal to confirm; rerun with --yes"
  printf 'Continue? [y/N] '
  IFS= read -r ANSWER </dev/tty
  case "$ANSWER" in
    y|Y|yes|YES) ;;
    *) echo "cancelled" >&2; exit 0 ;;
  esac
fi

if [ "$PURGE" -eq 1 ]; then
  printf '\nThis deletes every file and database row stored by this install. It cannot be undone.\n\n'
fi

# --- unit ------------------------------------------------------------------

if [ -f "$UNIT_FILE" ]; then
  log "stopping and disabling $UNIT_NAME.service"
  run "${SYSTEMCTL[@]}" disable --now "$UNIT_NAME.service" || echo "warning: could not stop $UNIT_NAME.service"
  run rm -f "$UNIT_FILE"
  run "${SYSTEMCTL[@]}" daemon-reload
else
  log "no systemd unit at $UNIT_FILE"
fi

# --- stack -----------------------------------------------------------------

if [ -n "$COMPOSE_FILE" ] && [ "${#COMPOSE[@]}" -gt 0 ]; then
  COMPOSE_ARGS=(-f "$COMPOSE_FILE")
  if [ -f "$ENV_FILE" ]; then
    COMPOSE_ARGS=(--env-file "$ENV_FILE" "${COMPOSE_ARGS[@]}")
  fi
  # The unit's ExecStop already runs compose down, so by now the containers are
  # usually gone and a second down only prints "no such container" errors.
  # --purge still runs down -v: it deletes the volumes even with no containers.
  if [ "$PURGE" -eq 1 ]; then
    VOLUMES_PURGED=1
    log "removing containers and volumes"
    run "${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" down -v
  elif [ "$DRY" -eq 1 ] || [ -n "$("${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" ps -q 2>/dev/null || true)" ]; then
    log "removing containers"
    run "${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" down
  else
    log "no containers left to remove"
  fi
elif [ "$PURGE" -eq 1 ]; then
  echo "warning: no compose file, so volumes were not deleted; remove them by hand if needed" >&2
fi

# --- files -----------------------------------------------------------------

if [ "$PURGE" -eq 1 ]; then
  log "deleting $ENV_FILE and generated compose file"
  run rm -f "$ENV_FILE"
  run rm -f terasandi-compose.yml
  if [ "$IMAGE_MODE" -eq 1 ]; then
    run rmdir "$INSTALL_DIR" 2>/dev/null || true
  fi
fi

printf '\nUninstalled.\n\n'
if [ "${VOLUMES_PURGED:-0}" -eq 1 ]; then
  printf '  Data:      deleted\n'
  printf '  Reinstall: rerun install.sh, then create the first account again\n'
elif [ "$PURGE" -eq 1 ]; then
  printf '  Data:      kept, no compose file found; remove the terasandi-prod volumes by hand\n'
  printf '  Reinstall: rerun install.sh, then create the first account again\n'
else
  printf '  Data:      kept in the terasandi-prod volumes\n'
  printf '  Reinstall: rerun install.sh\n'
fi
printf '  Left:      ghcr.io/rizkyfauziilmi/terasandi images, lingering for %s\n' "$USER"
