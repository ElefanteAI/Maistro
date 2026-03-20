#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  MAESTRO  ·  Launcher  ·  macOS & Linux
#
#  Usage:
#    bash start.sh
#    (or double-click in Finder after running install.sh once)
# ─────────────────────────────────────────────────────────────────────────────

# ── Terminal colors ───────────────────────────────────────────────────────────
if [ -t 1 ] && command -v tput &>/dev/null; then
  BOLD="$(tput bold)"
  GREEN="$(tput setaf 2)"
  YELLOW="$(tput setaf 3)"
  CYAN="$(tput setaf 6)"
  RESET="$(tput sgr0)"
else
  BOLD="" GREEN="" YELLOW="" CYAN="" RESET=""
fi

ok()   { echo "  ${GREEN}✓${RESET}  $*"; }
info() { echo "  •  $*"; }
warn() { echo "  ${YELLOW}!${RESET}  $*"; }

# ── Resolve script directory ──────────────────────────────────────────────────
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

IS_MAC=false
[[ "$OSTYPE" == "darwin"* ]] && IS_MAC=true

# ─────────────────────────────────────────────────────────────────────────────
#  Pre-flight checks
# ─────────────────────────────────────────────────────────────────────────────
clear
echo
echo "${BOLD}${CYAN}  MAESTRO  ·  Socratic Math Tutor  ·  v6.3.0${RESET}"
echo

# Check install was done
if [[ ! -f "$DIR/.env" ]]; then
  warn "Setup hasn't been run yet."
  read -rp "  Run the installer now? [Y/n]  " RUN_INSTALL
  RUN_INSTALL="${RUN_INSTALL:-Y}"
  if [[ "${RUN_INSTALL,,}" != "n" ]]; then
    bash "$DIR/install.sh"
    exit 0
  else
    echo "  Please run  bash install.sh  first."
    exit 1
  fi
fi

if ! command -v node &>/dev/null; then
  warn "Node.js is not installed. Please run  bash install.sh  first."
  exit 1
fi

# Read PORT from .env
PORT=$(grep '^PORT=' "$DIR/.env" 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')
PORT="${PORT:-3001}"

# Read which provider is configured
DEFAULT_PROVIDER=$(grep '^DEFAULT_PROVIDER=' "$DIR/.env" 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')
DEFAULT_PROVIDER="${DEFAULT_PROVIDER:-xai}"

# ─────────────────────────────────────────────────────────────────────────────
#  Start Ollama (if local AI is needed)
# ─────────────────────────────────────────────────────────────────────────────
if command -v ollama &>/dev/null; then
  if ! curl -sf http://localhost:11434/api/version &>/dev/null; then
    info "Starting Ollama service…"
    if $IS_MAC; then
      open -a Ollama 2>/dev/null || (ollama serve >/dev/null 2>&1 &)
    else
      ollama serve >/dev/null 2>&1 &
    fi
    # Give it a moment
    sleep 2
    curl -sf http://localhost:11434/api/version &>/dev/null && ok "Ollama service started" || \
      warn "Ollama didn't respond yet — it may still be starting up."
  else
    ok "Ollama service is running"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
#  Stop any previous MAESTRO server on this port
# ─────────────────────────────────────────────────────────────────────────────
EXISTING_PID=$(lsof -ti :"$PORT" 2>/dev/null || true)
if [[ -n "$EXISTING_PID" ]]; then
  info "Stopping previous server on port $PORT…"
  echo "$EXISTING_PID" | xargs kill -9 2>/dev/null || true
  sleep 1
fi

# ─────────────────────────────────────────────────────────────────────────────
#  Start MAESTRO server
# ─────────────────────────────────────────────────────────────────────────────
info "Starting MAESTRO server…"

# Open browser after a short delay (in background)
(
  for i in {1..12}; do
    sleep 1
    if curl -sf "http://localhost:${PORT}/api/health" &>/dev/null; then
      if $IS_MAC; then
        open "http://localhost:${PORT}"
      elif command -v xdg-open &>/dev/null; then
        xdg-open "http://localhost:${PORT}"
      fi
      break
    fi
  done
) &

# Run server in foreground
echo
echo "${BOLD}${GREEN}  ✓  MAESTRO is starting at http://localhost:${PORT}${RESET}"
echo "     Your browser will open automatically."
echo
echo "  ${YELLOW}Keep this window open while using MAESTRO.${RESET}"
echo "  Press  Ctrl+C  to stop the server."
echo
echo "  ─────────────────────────────────────────────────────"
echo

node "$DIR/server.js"
