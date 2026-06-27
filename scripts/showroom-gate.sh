#!/usr/bin/env bash
# Partner meeting / showroom — one command. No bullshit: must match handoff promises.
set -euo pipefail
cd "$(dirname "$0")/.."

export MAESTRO_ORCHESTRATOR="${MAESTRO_ORCHESTRATOR:-phase}"
export MAESTRO_AFFECT="${MAESTRO_AFFECT:-on}"
export MAESTRO_URL="${MAESTRO_URL:-http://localhost:3001}"
export PILOT_SIM_ARTIFACT="${PILOT_SIM_ARTIFACT:-student-engine/results/sim_s3q05_en_coherence_2026-06-24T16-35-19.json}"

if ! curl -sf "${MAESTRO_URL}/api/health" >/dev/null 2>&1; then
  echo "ERROR: Start server first:"
  echo "  MAESTRO_ORCHESTRATOR=phase MAESTRO_AFFECT=on PORT=3001 node server.js"
  exit 2
fi

echo "══════════════════════════════════════════════"
echo " MAESTRO SHOWROOM GATE — partner meeting prep"
echo "══════════════════════════════════════════════"
echo ""

echo "▶ Live safety replay (s3q05 production transcript)"
node scripts/replay_s3q05_live.js
echo ""

echo "▶ Adversary proof (3 personas, saved artifact)"
node scripts/assert-pilot-coherence.js "${PILOT_SIM_ARTIFACT}"
echo ""

echo "▶ Automated 5-min demo script"
node scripts/verify-showroom-demo.js
echo ""

echo "▶ Full pilot packaging"
node scripts/verify-coach-plane.js
node scripts/verify-partner-bank.js
node scripts/verify-student-launch.js
echo ""

echo "▶ Idle breadth (all 47 cartridges)"
IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js
echo ""

echo "▶ Tutor claim guard (bank-wide validators)"
node scripts/verify-tutor-claim-guard.js
echo ""

echo "▶ Hygiene"
node scripts/check_keyword_matching.js
node scripts/i18n/audit_ui.js
node scripts/i18n/audit.js --strict
echo ""

echo "══════════════════════════════════════════════"
echo " SHOWROOM GATE: GREEN"
echo ""
echo " Partner URLs:"
echo "   Browse:  ${MAESTRO_URL}/?partner=1&q=s3q05"
echo "   Student: ${MAESTRO_URL}/?q=s3q05"
echo "   Coach:   ${MAESTRO_URL}/?tutor=1&tutor_token=<secret>&q=s3q05"
echo "══════════════════════════════════════════════"