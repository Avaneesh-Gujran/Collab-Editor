#!/usr/bin/env bash
# stop.sh — Shut down all CoEdit services
# Usage: ./stop.sh

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$ROOT/.pids"
PG_BIN="/opt/homebrew/opt/postgresql@17/bin"
PG_DATA="/opt/homebrew/var/postgresql@17"

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

echo ""
echo -e "${BOLD}  CoEdit — Stopping services${RESET}"
echo "  ──────────────────────────────"
echo ""

stop_service() {
  local name="$1"
  local port="$2"
  local pid_file="$PID_DIR/${name}.pid"

  # Kill by saved PID first, then sweep port just in case
  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    # Kill the whole process group so child processes (ts-node, go run) die too
    pkill -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
    rm -f "$pid_file"
  fi

  # Belt-and-suspenders: kill anything still on the port
  lsof -ti tcp:"$port" | xargs kill -9 2>/dev/null || true

  echo -e "  ${GREEN}stopped${RESET}  ${name}"
}

stop_service "auth-service"      3002
stop_service "workspace-service" 3001
stop_service "collab-service"    3003
stop_service "frontend"          5173

# Stop PostgreSQL
"$PG_BIN/pg_ctl" -D "$PG_DATA" stop -m fast > /dev/null 2>&1 \
  && echo -e "  ${GREEN}stopped${RESET}  PostgreSQL" \
  || echo -e "  ${CYAN}skipped${RESET}  PostgreSQL (was not running)"

echo ""
echo -e "${BOLD}  All services stopped${RESET}"
echo ""
