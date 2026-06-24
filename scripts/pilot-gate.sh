#!/usr/bin/env bash
# v1 PARTNER PILOT GATE — what we sell (supervised Sec 3 s3q05), not maintainer marathon.
# Does NOT run sec3/sec4 81-cartridge batch (see scripts/gate-test.sh for engine regression).
#
# Usage:
#   MAESTRO_ORCHESTRATOR=phase MAESTRO_AFFECT=on ./scripts/pilot-gate.sh
#   PILOT_SIM_ARTIFACT=student-engine/results/sim_....json ./scripts/pilot-gate.sh  # skip re-sim
#   PILOT_SKIP_ADVERSARY=1 ./scripts/pilot-gate.sh  # replay + coach only
#
set -euo pipefail
cd "$(dirname "$0")/.."

export MAESTRO_ORCHESTRATOR="${MAESTRO_ORCHESTRATOR:-phase}"
export MAESTRO_AFFECT="${MAESTRO_AFFECT:-on}"
export MAESTRO_URL="${MAESTRO_URL:-http://localhost:3001}"
STUDENT_PROVIDER="${STUDENT_PROVIDER:-deepseek}"

if ! curl -sf "${MAESTRO_URL}/api/health" >/dev/null 2>&1; then
  echo "ERROR: MAESTRO not reachable at ${MAESTRO_URL}. Start server first."
  exit 2
fi

echo "=== [1/6] Live transcript replay (safety) ==="
node scripts/replay_s3q05_live.js

if [[ -z "${PILOT_SKIP_ADVERSARY:-}" ]]; then
  if [[ -n "${PILOT_SIM_ARTIFACT:-}" && -f "${PILOT_SIM_ARTIFACT}" ]]; then
    echo "=== [2/6] Adversary assert (existing artifact) ==="
    node scripts/assert-pilot-coherence.js "${PILOT_SIM_ARTIFACT}"
  else
    echo "=== [2/6] Adversary sim (s3q05 coherence × 3 personas) ==="
    node student-engine/run.js -p coherence -q s3q05 --provider "$STUDENT_PROVIDER" --save --quiet
    node scripts/assert-pilot-coherence.js
  fi
else
  echo "=== [2/6] Adversary SKIPPED (PILOT_SKIP_ADVERSARY set) ==="
fi

echo "=== [3/6] Coach plane (roster + export + topic CSV) ==="
node scripts/verify-coach-plane.js

echo "=== [4/6] Partner bank (all sec3+sec4 cartridges load) ==="
node scripts/verify-partner-bank.js

echo "=== [5/6] Student launch (all cartridges open with student plane) ==="
node scripts/verify-student-launch.js

echo "=== [6/6] Showroom demo script (5-min partner arcs) ==="
node scripts/verify-showroom-demo.js

echo ""
echo "PILOT GATE: GREEN (replay + adversary + coach + bank + launch + showroom demo)"
echo "Full partner prep: ./scripts/showroom-gate.sh"
echo "Shame test remains human — see docs/planning/partner-pilot-handoff.md"