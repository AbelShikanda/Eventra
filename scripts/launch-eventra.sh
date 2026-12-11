#!/usr/bin/env bash
# Eventra desktop launcher: serves the production build locally and opens it in
# a chromeless app window. Safe to run from a desktop shortcut (no terminal).
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"

for dir in "$HOME/.local/bin" "/usr/local/bin" "/usr/bin"; do
  if [[ -d "$dir" && ":$PATH:" != *":$dir:"* ]]; then
    PATH="$dir:$PATH"
  fi
done
export PATH

PORT="${EVENTRA_PORT:-4173}"
HOST="${EVENTRA_HOST:-127.0.0.1}"
URL="http://${HOST}:${PORT}"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/eventra"
LOG="$STATE_DIR/launcher.log"
PID_FILE="$STATE_DIR/server.pid"
PROFILE_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/eventra-app"
mkdir -p "$STATE_DIR" "$PROFILE_DIR"

log() { printf '%s %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*" >>"$LOG"; }

notify() {
  log "NOTIFY: $*"
  if command -v notify-send >/dev/null 2>&1; then
    notify-send --app-name="Eventra" "Eventra" "$*" >/dev/null 2>&1 || true
  fi
}

healthy() {
  curl -fsS --max-time 2 "$URL/__health" 2>/dev/null | grep -q '^ok$'
}

needs_build() {
  [[ ! -f "$ROOT/dist/index.html" ]] && return 0
  local newer
  newer="$(find "$ROOT/src" "$ROOT/drizzle" "$ROOT/index.html" "$ROOT/package.json" \
    "$ROOT/vite.config.ts" -newer "$ROOT/dist/index.html" -type f -print -quit 2>/dev/null || true)"
  [[ -n "$newer" ]]
}

stop_server() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      log "Stopped server pid $pid"
    fi
    rm -f "$PID_FILE"
  fi
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${PORT}/tcp" >/dev/null 2>&1 || true
  fi
}

open_app() {
  if [[ "${EVENTRA_NO_OPEN:-0}" == "1" ]]; then
    log "EVENTRA_NO_OPEN=1; not opening a browser"
    return 0
  fi
  local browser
  for browser in google-chrome google-chrome-stable chromium chromium-browser brave-browser microsoft-edge; do
    if command -v "$browser" >/dev/null 2>&1; then
      nohup "$browser" \
        --app="$URL" \
        --class=Eventra \
        --user-data-dir="$PROFILE_DIR" \
        --no-first-run \
        --no-default-browser-check \
        --new-window >/dev/null 2>&1 &
      log "Opened $browser --app=$URL"
      return 0
    fi
  done
  if command -v xdg-open >/dev/null 2>&1; then
    nohup xdg-open "$URL" >/dev/null 2>&1 &
    log "Opened default browser $URL"
    return 0
  fi
  notify "No browser found to open $URL"
  return 1
}

wait_healthy() {
  local tries="${1:-40}" i
  for ((i = 0; i < tries; i++)); do
    if healthy; then return 0; fi
    sleep 0.5
  done
  return 1
}

case "${1:-}" in
  --stop)
    stop_server
    notify "Eventra stopped."
    exit 0
    ;;
  --status)
    if healthy; then echo "running: $URL"; else echo "not running"; fi
    exit 0
    ;;
  --rebuild)
    (cd "$ROOT" && npm run build >>"$LOG" 2>&1) || {
      notify "Build failed. See $LOG"
      exit 1
    }
    stop_server
    ;;
esac

if healthy; then
  log "Already running at $URL"
  open_app
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  notify "Node.js is required to start Eventra."
  exit 1
fi

if needs_build; then
  log "Building Eventra"
  if ! (cd "$ROOT" && npm run build >>"$LOG" 2>&1); then
    notify "Build failed. See $LOG"
    exit 1
  fi
fi

log "Starting server on $URL"
nohup node "$ROOT/scripts/serve-dist.mjs" --host "$HOST" --port "$PORT" >>"$LOG" 2>&1 &
echo $! >"$PID_FILE"

if wait_healthy 40; then
  open_app
  exit 0
fi

notify "Eventra server did not start. See $LOG"
exit 1
