#!/bin/bash
# Preflight for student sim runs. Blocks if MAESTRO server or key missing.
# Usage: source or ./preflight_sim.sh [--provider deepseek] [MAESTRO_URL]
# Exits 0 if ok, 2 if blocked.

set -euo pipefail

PROVIDER="ollama"
MAESTRO_URL="${MAESTRO_URL:-http://127.0.0.1:3199}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --provider) PROVIDER="$2"; shift 2 ;;
    http*) MAESTRO_URL="$1"; shift ;;
    *) shift ;;
  esac
done

echo "[preflight] Checking MAESTRO at ${MAESTRO_URL} ..."
if ! curl -sf "${MAESTRO_URL}/api/health" >/dev/null 2>&1; then
  echo "ERROR: MAESTRO server not reachable at ${MAESTRO_URL} (start with npm start or equivalent)."
  exit 2
fi

if [[ "$PROVIDER" == "deepseek" ]]; then
  if [[ -z "${DEEPSEEK_API_KEY:-}" || "${DEEPSEEK_API_KEY}" == "placeholder" ]]; then
    echo "ERROR: DEEPSEEK_API_KEY not set or placeholder for --provider deepseek."
    exit 2
  fi
  echo "[preflight] DEEPSEEK_API_KEY present."
fi

echo "[preflight] OK. MAESTRO reachable, provider checks passed."
