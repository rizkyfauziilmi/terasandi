#!/usr/bin/env bash
# Remove a Terasandi install made by install.sh.
#
#   bash uninstall.sh                        # interactive wizard: directory, runtime, items, confirm
#   bash uninstall.sh --volumes --env        # also delete the volumes and .env.production
#   bash uninstall.sh --purge                # delete volumes, env, compose file, and images
#   bash uninstall.sh --dry-run              # print what would run, change nothing
#   bash uninstall.sh --yes                  # skip the prompts (required without a terminal)
#
# A terminal gets a step-by-step wizard: install directory, container runtime,
# one question per item, then a summary to confirm. Flags answer a step early;
# with --yes, anything not passed as a flag is kept. Image installs live in
# /opt/terasandi (root) or ~/.local/share/terasandi; TERASANDI_DIR overrides
# both.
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

# Empty means "not passed": the item is asked in the wizard, or kept with --yes.
DELETE_VOLUMES=""
DELETE_ENV=""
DELETE_COMPOSE=""
DELETE_IMAGES=""
ASSUME_YES=0
DRY=0
ENV_FILE=.env.production
UNIT_NAME=terasandi
INSTALL_DIR=""

usage() {
  sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --volumes) DELETE_VOLUMES=1; shift ;;
    --keep-volumes) DELETE_VOLUMES=0; shift ;;
    --env) DELETE_ENV=1; shift ;;
    --keep-env) DELETE_ENV=0; shift ;;
    --compose) DELETE_COMPOSE=1; shift ;;
    --keep-compose) DELETE_COMPOSE=0; shift ;;
    --images) DELETE_IMAGES=1; shift ;;
    --keep-images) DELETE_IMAGES=0; shift ;;
    --purge) DELETE_VOLUMES=1; DELETE_ENV=1; DELETE_COMPOSE=1; DELETE_IMAGES=1; shift ;;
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
describe() { if [ "$1" -eq 1 ]; then printf 'deleted'; else printf 'kept'; fi; }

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

# Each choose() prompt is skipped when the matching flag was given, and --yes
# or a missing terminal keeps the item.
INTERACTIVE=0
if [ "$HAS_TTY" -eq 1 ] && [ "$ASSUME_YES" -ne 1 ]; then INTERACTIVE=1; fi

ask() {
  local answer
  printf '%s' "$1" >&2
  IFS= read -r answer </dev/tty || answer=""
  printf '%s' "$answer"
}

# --- wizard: directory -----------------------------------------------------

if [ "$INTERACTIVE" -eq 1 ]; then
  ANSWER=$(ask "Install directory [$INSTALL_DIR]: ")
  if [ -n "$ANSWER" ]; then
    [ -d "$ANSWER" ] || die "directory not found: $ANSWER"
    INSTALL_DIR=$(cd -- "$ANSWER" && pwd)
    cd "$INSTALL_DIR"
  fi
fi

if [ -f terasandi-compose.yml ]; then
  COMPOSE_FILE=terasandi-compose.yml
  IMAGE_MODE=1
elif [ -f docker-compose.prod.yml ]; then
  COMPOSE_FILE=docker-compose.prod.yml
  IMAGE_MODE=0
else
  COMPOSE_FILE=""
  IMAGE_MODE=0
fi

# --- wizard: runtime -------------------------------------------------------

DOCKER_COMPOSE=0
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  DOCKER_COMPOSE=1
fi
PODMAN_COMPOSE=0
if command -v podman >/dev/null 2>&1 && command -v podman-compose >/dev/null 2>&1; then
  PODMAN_COMPOSE=1
fi

if [ "$DOCKER_COMPOSE" -eq 1 ]; then RUNTIME_CHOICE=docker
elif [ "$PODMAN_COMPOSE" -eq 1 ]; then RUNTIME_CHOICE=podman
else RUNTIME_CHOICE=""
fi

if [ "$INTERACTIVE" -eq 1 ] && [ -n "$RUNTIME_CHOICE" ]; then
  ANSWER=$(ask "Container runtime (docker|podman) [$RUNTIME_CHOICE]: ")
  [ -n "$ANSWER" ] && RUNTIME_CHOICE=$ANSWER
  case "$RUNTIME_CHOICE" in
    docker) [ "$DOCKER_COMPOSE" -eq 1 ] || die "docker compose is not available" ;;
    podman) [ "$PODMAN_COMPOSE" -eq 1 ] || die "podman-compose is not available" ;;
    *) die "unknown runtime: $RUNTIME_CHOICE (use docker or podman)" ;;
  esac
fi

COMPOSE=()
case "$RUNTIME_CHOICE" in
  docker) COMPOSE=(docker compose) ;;
  podman) COMPOSE=(podman-compose) ;;
esac
RUNTIME=$RUNTIME_CHOICE

if [ -z "$RUNTIME" ]; then
  if command -v podman >/dev/null 2>&1; then RUNTIME=podman
  elif command -v docker >/dev/null 2>&1; then RUNTIME=docker
  fi
fi

terasandi_images() {
  [ -n "$RUNTIME" ] || return 0
  "$RUNTIME" images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null |
    grep -E '^ghcr\.io/rizkyfauziilmi/terasandi(-migrator)?:' || true
}

# --- wizard: items ---------------------------------------------------------

choose() {
  local label=$1 current=$2 answer

  if [ -n "$current" ]; then
    printf '%s' "$current"
    return
  fi

  if [ "$INTERACTIVE" -ne 1 ]; then
    printf '0'
    return
  fi

  ANSWER=$(ask "$label [y/N] ")
  case "$ANSWER" in
    y|Y|yes|YES) printf '1' ;;
    *) printf '0' ;;
  esac
}

if [ -n "$COMPOSE_FILE" ]; then
  DELETE_VOLUMES=$(choose "Delete the Postgres and MinIO volumes (all data)?" "$DELETE_VOLUMES")
elif [ "$DELETE_VOLUMES" = 1 ]; then
  echo "warning: no compose file, so volumes cannot be deleted here" >&2
  DELETE_VOLUMES=0
else
  DELETE_VOLUMES=0
fi

if [ -f "$ENV_FILE" ]; then
  DELETE_ENV=$(choose "Delete $ENV_FILE?" "$DELETE_ENV")
else
  DELETE_ENV=0
fi

if [ -f terasandi-compose.yml ]; then
  DELETE_COMPOSE=$(choose "Delete the generated terasandi-compose.yml?" "$DELETE_COMPOSE")
else
  DELETE_COMPOSE=0
fi

if [ -n "$(terasandi_images)" ]; then
  DELETE_IMAGES=$(choose "Delete the Terasandi images?" "$DELETE_IMAGES")
else
  DELETE_IMAGES=0
fi

# --- plan ------------------------------------------------------------------

printf 'This removes the Terasandi install in %s:\n\n' "$INSTALL_DIR"
printf '  unit:    %s\n' "$UNIT_FILE"
if [ -n "$COMPOSE_FILE" ]; then
  printf '  stack:   %s (%s)\n' "$COMPOSE_FILE" "${RUNTIME:-no runtime}"
else
  printf '  stack:   no compose file found, containers are left alone\n'
fi
printf '  volumes: %s (Postgres and MinIO data)\n' "$(describe "$DELETE_VOLUMES")"
printf '  env:     %s (%s)\n' "$(describe "$DELETE_ENV")" "$ENV_FILE"
printf '  compose: %s (terasandi-compose.yml)\n' "$(describe "$DELETE_COMPOSE")"
printf '  images:  %s (ghcr.io/rizkyfauziilmi/terasandi)\n' "$(describe "$DELETE_IMAGES")"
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

if [ "$DELETE_VOLUMES" -eq 1 ]; then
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
  # Deleting volumes still runs down -v: it removes them with no containers.
  if [ "$DELETE_VOLUMES" -eq 1 ]; then
    log "removing containers and volumes"
    run "${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" down -v
  elif [ "$DRY" -eq 1 ] || [ -n "$("${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" ps -q 2>/dev/null || true)" ]; then
    log "removing containers"
    run "${COMPOSE[@]}" "${COMPOSE_ARGS[@]}" down
  else
    log "no containers left to remove"
  fi
fi

# --- files -----------------------------------------------------------------

if [ "$DELETE_ENV" -eq 1 ]; then
  log "deleting $ENV_FILE"
  run rm -f "$ENV_FILE"
fi

if [ "$DELETE_COMPOSE" -eq 1 ]; then
  log "deleting terasandi-compose.yml"
  run rm -f terasandi-compose.yml
fi

if [ "$DELETE_ENV" -eq 1 ] && [ "$DELETE_COMPOSE" -eq 1 ] && [ "$IMAGE_MODE" -eq 1 ]; then
  run rmdir "$INSTALL_DIR" 2>/dev/null || true
fi

# --- images ----------------------------------------------------------------

if [ "$DELETE_IMAGES" -eq 1 ]; then
  log "removing Terasandi images"
  terasandi_images | while IFS= read -r ref; do
    run "$RUNTIME" rmi -f "$ref" || echo "warning: could not remove $ref" >&2
  done
fi

printf '\nUninstalled.\n\n'
printf '  Data:      %s\n' "$(describe "$DELETE_VOLUMES")"
printf '  Env:       %s\n' "$(describe "$DELETE_ENV")"
printf '  Compose:   %s\n' "$(describe "$DELETE_COMPOSE")"
printf '  Images:    %s\n' "$(describe "$DELETE_IMAGES")"
if [ "$DELETE_VOLUMES" -eq 1 ]; then
  printf '  Reinstall: rerun install.sh, then create the first account again\n'
else
  printf '  Reinstall: rerun install.sh to reuse the same data\n'
fi
printf '  Left:      lingering for %s\n' "$USER"
