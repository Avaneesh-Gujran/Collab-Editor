#!/usr/bin/env bash
# start.sh — Boot all CoEdit services locally
# Usage: ./start.sh
# Stop with: ./stop.sh

set -euo pipefail

# ── Colours ──────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

info()    { echo -e "${CYAN}[info]${RESET}  $*"; }
success() { echo -e "${GREEN}[ok]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[warn]${RESET}  $*"; }
error()   { echo -e "${RED}[error]${RESET} $*"; }

# ── Paths ─────────────────────────────────────────────────────────────────────
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PG_BIN="/opt/homebrew/opt/postgresql@17/bin"
PG_DATA="/opt/homebrew/var/postgresql@17"
LOG_DIR="$ROOT/.logs"
PID_DIR="$ROOT/.pids"

mkdir -p "$LOG_DIR" "$PID_DIR"

echo ""
echo -e "${BOLD}  CoEdit — Starting services${RESET}"
echo "  ──────────────────────────────"
echo ""

# ── 1. PostgreSQL ─────────────────────────────────────────────────────────────
info "PostgreSQL..."
if "$PG_BIN/pg_isready" -q 2>/dev/null; then
  success "PostgreSQL already running"
else
  "$PG_BIN/pg_ctl" -D "$PG_DATA" -l "$LOG_DIR/postgres.log" start -w -t 15 > /dev/null 2>&1 \
    && success "PostgreSQL started" \
    || { error "PostgreSQL failed to start — check $LOG_DIR/postgres.log"; exit 1; }
fi

# ── 2. Redis ──────────────────────────────────────────────────────────────────
info "Redis..."
if redis-cli ping > /dev/null 2>&1; then
  success "Redis already running"
else
  brew services start redis > /dev/null 2>&1
  sleep 2
  redis-cli ping > /dev/null 2>&1 \
    && success "Redis started" \
    || { error "Redis failed to start"; exit 1; }
fi

# ── Helper: start a background service ───────────────────────────────────────
start_service() {
  local name="$1"       # display name
  local dir="$2"        # working directory
  local cmd="$3"        # command to run
  local port="$4"       # port to poll
  local log="$LOG_DIR/${name}.log"
  local pid_file="$PID_DIR/${name}.pid"

  info "${name}..."

  # Kill any lingering process on the port
  lsof -ti tcp:"$port" | xargs kill -9 2>/dev/null || true

  eval "$cmd" > "$log" 2>&1 &
  local pid=$!
  echo "$pid" > "$pid_file"

  # Wait up to 20s for the port to open
  local waited=0
  while ! lsof -ti tcp:"$port" > /dev/null 2>&1; do
    sleep 0.5; waited=$((waited + 1))
    if [ "$waited" -ge 40 ]; then
      error "${name} did not start in time — check $log"
      exit 1
    fi
  done

  success "${name} running  (pid $pid, port $port)"
}

# ── 3. auth-service ───────────────────────────────────────────────────────────
start_service "auth-service" \
  "$ROOT/auth-service" \
  "cd '$ROOT/auth-service' && npm run dev" \
  3002

# ── 4. workspace-service ──────────────────────────────────────────────────────
start_service "workspace-service" \
  "$ROOT/workspace-service" \
  "cd '$ROOT/workspace-service' && npm run dev" \
  3001

# ── 5. collab-service ─────────────────────────────────────────────────────────
start_service "collab-service" \
  "$ROOT/collab-service" \
  "cd '$ROOT/collab-service' && COLLAB_SERVICE_TOKEN=coedit-collab-secret go run ." \
  3003

# ── 6. frontend ───────────────────────────────────────────────────────────────
start_service "frontend" \
  "$ROOT/frontend" \
  "cd '$ROOT/frontend' && npm run dev" \
  5173

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}  All services are up${RESET}"
echo "  ──────────────────────────────"
echo -e "  Frontend   →  ${CYAN}http://localhost:5173${RESET}"
echo -e "  Auth API   →  http://localhost:3002"
echo -e "  Docs API   →  http://localhost:3001"
echo -e "  Collab WS  →  ws://localhost:3003"
echo ""
echo -e "  Logs:  ${LOG_DIR/$ROOT\//}/"
echo -e "  Stop:  ${BOLD}./stop.sh${RESET}"
echo ""
