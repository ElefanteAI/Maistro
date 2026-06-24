#!/usr/bin/env bash
# MAESTRO MAINTAINER gates — engine regression (sec3/sec4 batch). NOT the partner pilot gate.
# Partner / sales release: ./scripts/pilot-gate.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export MAESTRO_ORCHESTRATOR="${MAESTRO_ORCHESTRATOR:-phase}"
export MAESTRO_AFFECT="${MAESTRO_AFFECT:-on}"
export MAESTRO_TUTOR_PROFILE="${MAESTRO_TUTOR_PROFILE:-test}"
export DEFAULT_PROVIDER="${DEFAULT_PROVIDER:-ollama}"
STUDENT_PROVIDER="${STUDENT_PROVIDER:-deepseek}"

echo "=== Coherence smoke (s3q05, test tutor) ==="
node student-engine/run.js -p coherence -q s3q05 --provider "$STUDENT_PROVIDER" --save --quiet

echo "=== Sec3 core batch ==="
node student-engine/run.js --batch sec3 -p core --provider "$STUDENT_PROVIDER" --save --quiet

echo "=== Sec4 core batch ==="
node student-engine/run.js --batch sec4 -p core --provider "$STUDENT_PROVIDER" --save --quiet

if [[ -n "${DEEPSEEK_API_KEY:-}" && "${DEEPSEEK_API_KEY}" != "placeholder" ]]; then
  echo "=== Production tutor smoke (DeepSeek, s3q05 coherence) ==="
  MAESTRO_SIM_TUTOR_PROFILE=production node student-engine/run.js -p coherence -q s3q05 --provider "$STUDENT_PROVIDER" --save --quiet
else
  echo "=== Skipping production tutor smoke (DEEPSEEK_API_KEY not set) ==="
fi

echo "Done. See student-engine/results/"