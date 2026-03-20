#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  MAESTRO  ·  Automatic Installer  ·  macOS & Linux
#
#  Usage:
#    bash install.sh
#
#  What this does:
#    1. Installs Node.js  (if needed)
#    2. Installs npm dependencies
#    3. Installs Ollama  (local AI engine — runs on your computer)
#    4. Downloads the AI model  (~5 GB, one-time download)
#    5. Asks for your xAI API key and writes the .env config
# ─────────────────────────────────────────────────────────────────────────────

# ── Terminal colors ───────────────────────────────────────────────────────────
if [ -t 1 ] && command -v tput &>/dev/null; then
  BOLD="$(tput bold)"
  RED="$(tput setaf 1)"
  GREEN="$(tput setaf 2)"
  YELLOW="$(tput setaf 3)"
  CYAN="$(tput setaf 6)"
  RESET="$(tput sgr0)"
else
  BOLD="" RED="" GREEN="" YELLOW="" CYAN="" RESET=""
fi

step()  { echo; echo "${BOLD}${CYAN}  ▶  $*${RESET}"; }
ok()    { echo "     ${GREEN}✓${RESET}  $*"; }
warn()  { echo "     ${YELLOW}!${RESET}  $*"; }
info()  { echo "     •  $*"; }
fail()  { echo; echo "     ${RED}ERROR:${RESET}  $*"; echo; exit 1; }
hr()    { echo "  ─────────────────────────────────────────────────────"; }

# ── Resolve script directory ──────────────────────────────────────────────────
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

# ── OS detection ──────────────────────────────────────────────────────────────
IS_MAC=false
IS_LINUX=false
[[ "$OSTYPE" == "darwin"* ]] && IS_MAC=true || IS_LINUX=true

# ─────────────────────────────────────────────────────────────────────────────
#  BANNER
# ─────────────────────────────────────────────────────────────────────────────
clear
echo
echo "${BOLD}${CYAN}  ╔══════════════════════════════════════════════════════╗${RESET}"
echo "${BOLD}${CYAN}  ║     M A E S T R O  ·  Socratic Math Tutor           ║${RESET}"
echo "${BOLD}${CYAN}  ║     Quebec CST  ·  Secondary 3 & 4  ·  v6.3.0       ║${RESET}"
echo "${BOLD}${CYAN}  ╚══════════════════════════════════════════════════════╝${RESET}"
echo
echo "  Welcome! This installer sets up everything you need."
echo "  Estimated time: 10–20 min  (most of that is the AI download)"
echo
echo "  What will be installed:"
echo "    • Node.js            — runs the MAESTRO server"
echo "    • Ollama             — runs AI locally on your computer"
echo "    • AI model qwen3.5   — the brain (~5 GB download, one-time)"
echo "    • Your xAI API key   — optional cloud AI (faster responses)"
echo
read -rp "  Press Enter to begin, or Ctrl+C to cancel… "
echo

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 1 — Node.js
# ─────────────────────────────────────────────────────────────────────────────
step "Step 1 of 5  —  Node.js"

_install_node() {
  if $IS_MAC; then
    if command -v brew &>/dev/null; then
      info "Installing via Homebrew…"
      brew install node 2>&1 | tail -3
    else
      info "Homebrew not found. Installing Homebrew first (~2 min)…"
      /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)" || \
        fail "Could not install Homebrew. Install Node.js manually from https://nodejs.org"
      # Add to PATH for Apple Silicon
      [[ -f /opt/homebrew/bin/brew ]] && eval "$(/opt/homebrew/bin/brew shellenv)"
      brew install node
    fi
  else
    # Linux — try apt/dnf/yum in order
    if command -v apt-get &>/dev/null; then
      info "Installing Node.js LTS via NodeSource (apt)…"
      curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash - 2>/dev/null
      sudo apt-get install -y nodejs 2>/dev/null
    elif command -v dnf &>/dev/null; then
      sudo dnf install -y nodejs
    elif command -v yum &>/dev/null; then
      sudo yum install -y nodejs
    else
      fail "Cannot auto-install Node.js on this system. Please install it manually from https://nodejs.org"
    fi
  fi
}

NODE_OK=false
if command -v node &>/dev/null; then
  NODE_MAJOR=$(node -e "process.stdout.write(process.versions.node.split('.')[0])" 2>/dev/null || echo "0")
  if [[ "$NODE_MAJOR" -ge 18 ]]; then
    ok "Node.js v$(node --version | tr -d 'v') is already installed"
    NODE_OK=true
  else
    warn "Node.js v$(node --version | tr -d 'v') is installed but version 18+ is required. Upgrading…"
  fi
fi

if ! $NODE_OK; then
  _install_node
  NODE_MAJOR=$(node -e "process.stdout.write(process.versions.node.split('.')[0])" 2>/dev/null || echo "0")
  [[ "$NODE_MAJOR" -ge 18 ]] && ok "Node.js v$(node --version | tr -d 'v') installed" || \
    fail "Node.js installation failed. Please install it manually from https://nodejs.org"
fi

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 2 — npm dependencies
# ─────────────────────────────────────────────────────────────────────────────
step "Step 2 of 5  —  Project dependencies"
info "Running npm install…"
npm install --silent
ok "All dependencies installed"

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 3 — Ollama
# ─────────────────────────────────────────────────────────────────────────────
step "Step 3 of 5  —  Ollama  (local AI engine)"

if command -v ollama &>/dev/null; then
  ok "Ollama is already installed"
else
  info "Installing Ollama…"
  if $IS_MAC && command -v brew &>/dev/null; then
    brew install --quiet ollama 2>&1 | tail -2
  else
    # Official installer — works on both macOS and Linux
    curl -fsSL https://ollama.com/install.sh | sh 2>&1 | grep -v "^$" | tail -5
  fi
  command -v ollama &>/dev/null && ok "Ollama installed" || \
    fail "Ollama installation failed. Please visit https://ollama.com and install manually."
fi

# Start Ollama service if not running
_start_ollama() {
  if $IS_MAC; then
    # Try to start Ollama.app first, then fall back to CLI
    open -a Ollama 2>/dev/null || (ollama serve >/dev/null 2>&1 &)
  else
    ollama serve >/dev/null 2>&1 &
  fi
  # Wait up to 8 seconds for service to be ready
  for i in {1..8}; do
    sleep 1
    curl -sf http://localhost:11434/api/version &>/dev/null && return 0
  done
  return 1
}

if curl -sf http://localhost:11434/api/version &>/dev/null; then
  ok "Ollama service is running"
else
  info "Starting Ollama service…"
  if _start_ollama; then
    ok "Ollama service started"
  else
    warn "Ollama service didn't respond — it may start later automatically."
    warn "If the model download below fails, run: ollama serve"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 4 — AI Model
# ─────────────────────────────────────────────────────────────────────────────
step "Step 4 of 5  —  AI Model download"

OLLAMA_MODEL="qwen3.5:9b"

if ollama show "${OLLAMA_MODEL}" &>/dev/null 2>&1; then
  ok "Model '${OLLAMA_MODEL}' is already on your computer"
else
  echo
  echo "  The AI model '${OLLAMA_MODEL}' needs to be downloaded."
  echo "  Size: approximately 5 GB"
  echo "  Time: 5–20 minutes depending on your internet speed"
  echo
  warn "Make sure you have enough disk space and a stable connection."
  echo
  read -rp "     Download now? [Y/n]  " DOWNLOAD_MODEL
  DOWNLOAD_MODEL="${DOWNLOAD_MODEL:-Y}"

  if [[ "${DOWNLOAD_MODEL,,}" != "n" ]]; then
    echo
    info "Starting download. A progress bar will appear below…"
    echo
    if ! ollama pull "${OLLAMA_MODEL}"; then
      echo
      warn "Model download failed. Common causes:"
      warn "  • Ollama service isn't running  →  try: ollama serve"
      warn "  • No internet connection"
      warn "  • Model name changed  →  check: https://ollama.com/library"
      echo
      warn "You can download it later by running:  ollama pull ${OLLAMA_MODEL}"
      warn "Until then, MAESTRO will require your xAI API key to work."
    else
      echo
      ok "Model downloaded and ready"
    fi
  else
    warn "Skipped. To download later:  ollama pull ${OLLAMA_MODEL}"
    warn "Until the model is downloaded, MAESTRO needs your xAI API key."
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
#  STEP 5 — Configuration (.env)
# ─────────────────────────────────────────────────────────────────────────────
step "Step 5 of 5  —  Configuration"

SKIP_ENV=false
if [[ -f "$DIR/.env" ]]; then
  warn "A .env configuration file already exists."
  read -rp "     Re-configure? This will overwrite your current settings. [y/N]  " RECONFIG
  [[ "${RECONFIG,,}" == "y" ]] || { ok "Keeping existing .env"; SKIP_ENV=true; }
fi

if ! $SKIP_ENV; then
  echo
  echo "  ${BOLD}xAI API Key${RESET}  (optional, but gives better AI responses)"
  hr
  echo
  echo "  MAESTRO works with two AI systems:"
  echo
  echo "    1. ${BOLD}Local Ollama${RESET}  — runs on your computer, no cost, no internet"
  echo "    2. ${BOLD}xAI Grok${RESET}     — cloud AI, much smarter, needs an API key"
  echo
  echo "  Both work great. Grok gives richer tutoring explanations."
  echo
  echo "  To get a free xAI API key (takes 2 minutes):"
  echo "    1. Open  ${CYAN}https://console.x.ai${RESET}  in your browser"
  echo "    2. Sign in with your X / Twitter account"
  echo "    3. Click  'API Keys'  →  'Create API Key'"
  echo "    4. Copy the key and paste it below"
  echo
  echo "  ${YELLOW}Tip: You won't see the key as you type — that's normal (security).${RESET}"
  echo
  read -rsp "     Paste your xAI API key  (or press Enter to skip): " XAI_KEY
  echo

  if [[ -n "$XAI_KEY" && "$XAI_KEY" != "placeholder" ]]; then
    DEFAULT_PROVIDER="xai"
    ok "xAI API key saved  —  will use Grok AI for tutoring"
  else
    XAI_KEY="placeholder"
    DEFAULT_PROVIDER="ollama"
    ok "No API key  —  will use local Ollama AI for tutoring"
  fi

  # Write .env
  cat > "$DIR/.env" <<EOF
# ─────────────────────────────────────────
#  MAESTRO  ·  Configuration
#  Generated by installer on $(date '+%Y-%m-%d %H:%M')
# ─────────────────────────────────────────

# ── xAI / Grok  (cloud AI)
#    Get your key at: https://console.x.ai
XAI_API_KEY=${XAI_KEY}
XAI_MODEL=grok-4-1-fast-reasoning
XAI_BASE_URL=https://api.x.ai/v1

# ── Ollama  (local AI — no internet needed)
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:9b

# ── Active AI provider: 'xai' or 'ollama'
#    You can switch this in the app's settings panel
DEFAULT_PROVIDER=${DEFAULT_PROVIDER}

# ── Server port
PORT=3001
EOF
  ok ".env configuration file saved"
fi

# ─────────────────────────────────────────────────────────────────────────────
#  DONE
# ─────────────────────────────────────────────────────────────────────────────
echo
echo "${BOLD}${GREEN}  ╔══════════════════════════════════════════════════════╗${RESET}"
echo "${BOLD}${GREEN}  ║   ✓  MAESTRO is installed and ready!                ║${RESET}"
echo "${BOLD}${GREEN}  ╚══════════════════════════════════════════════════════╝${RESET}"
echo
echo "  To start MAESTRO anytime, run:"
echo "    ${BOLD}bash start.sh${RESET}"
echo
echo "  On macOS you can also double-click  start.sh  in Finder."
echo
read -rp "  Start MAESTRO now? [Y/n]  " START_NOW
START_NOW="${START_NOW:-Y}"
if [[ "${START_NOW,,}" != "n" ]]; then
  echo
  bash "$DIR/start.sh"
fi
