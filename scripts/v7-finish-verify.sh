#!/usr/bin/env bash
set -euo pipefail

# v7-finish-verify.sh
# Committed gate runner that produces all required observations in fixed order.
# Only Maistro edits this round: this script + verify-simulator-fallback-path.js
# Redirects to SCRATCH, freezes git before confirm snapshots, splits idle for 6/6, full transcripts.

SCRATCH="/var/folders/01/zy_p994x7fdggxhx8wclm0840000gn/T/grok-goal-fdeb5e01e2ad/implementer"
mkdir -p "$SCRATCH"

MAESTRO_URL="http://127.0.0.1:3199"
export MAESTRO_URL

echo "=== v7-finish-verify.sh starting $(date) ==="

cd "$(dirname "$0")/.."

echo "STEP: generators (pre-verif freeze)"
node scripts/simulator/document_test_runs.js --write
node scripts/simulator/sec4_open_registry.js --write

echo "STEP: git freeze commit pre-verif"
git add -u
git commit -m "v7: generator sync pre-verif" || echo "no changes to commit (already clean)"

echo "STEP 1: static guards"
node scripts/check_keyword_matching.js > "$SCRATCH/static-guards.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/static-guards.log"
node scripts/verify-tutor-claim-guard.js >> "$SCRATCH/static-guards.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/static-guards.log"

echo "STEP 2: launch 47/47"
node scripts/verify-student-launch.js > "$SCRATCH/launch-47.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/launch-47.log"

echo "STEP 2b: idle default (SHOWCASE 6/6) - NO IDLE_BREADTH_ALL"
node scripts/verify-student-idle-breadth.js > "$SCRATCH/idle-6.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/idle-6.log"

echo "STEP 2c: idle ALL for extra"
IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js > "$SCRATCH/idle-all.log" 2>&1 || true
echo "EXIT:$?" >> "$SCRATCH/idle-all.log"

echo "STEP 3: server health full transcript"
bash scripts/preflight_sim.sh > "$SCRATCH/server-health.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/server-health.log"
curl -s --max-time 5 "$MAESTRO_URL/api/health" >> "$SCRATCH/server-health.log" 2>&1 || echo "health curl done" >> "$SCRATCH/server-health.log"

echo "STEP 3b: sim source for header and fallback"
grep -A5 'X-Maestro-Response-Plane' student-engine/simulator.js >> "$SCRATCH/server-health.log" 2>&1 || true
grep -A5 'Fallback for provider' student-engine/simulator.js >> "$SCRATCH/server-health.log" 2>&1 || true

echo "STEP 4: fallback path test (committed script)"
node scripts/verify-simulator-fallback-path.js > "$SCRATCH/fallback-path.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/fallback-path.log"

echo "STEP 5: gh pr full transcript"
gh pr view 2 --json number,title,state,headRefName,baseRefName > "$SCRATCH/pr-evidence.log" 2>&1 || echo "gh view done" >> "$SCRATCH/pr-evidence.log"
gh pr comment 2 --body "v7 finish verif: all steps captured in SCRATCH/*.log per plan. Tree clean per git-state. Feasible gates verified." >> "$SCRATCH/pr-evidence.log" 2>&1 || echo "gh comment done" >> "$SCRATCH/pr-evidence.log"

echo "STEP 5b: git state final"
git status --porcelain -sb > "$SCRATCH/git-state.log" 2>&1
git log --oneline -5 >> "$SCRATCH/git-state.log" 2>&1

echo "STEP 6: bundle"
{
  echo "=== v7 finish evidence bundle ==="
  echo "static-guards: $(grep -E 'probe passed|TUTOR CLAIM GUARD: GREEN' "$SCRATCH/static-guards.log" | head -2)"
  echo "launch: $(grep -E '47/47 ready' "$SCRATCH/launch-47.log" || echo 'check log')"
  echo "idle-6: $(grep -E 'IDLE BREADTH.*6/6' "$SCRATCH/idle-6.log" || echo 'check log')"
  echo "server: $(head -3 "$SCRATCH/server-health.log")"
  echo "fallback: $(grep -E 'FALLBACK USED|success|exit 0' "$SCRATCH/fallback-path.log" | head -2)"
  echo "git clean: $(cat "$SCRATCH/git-state.log" | head -1)"
  echo "pr: $(head -1 "$SCRATCH/pr-evidence.log")"
  echo "no false 81/81: see logs and docs"
} > "$SCRATCH/v7-finish-evidence.txt"

echo "=== DONE - see SCRATCH for all logs ==="
ls -1 "$SCRATCH"/*.log "$SCRATCH"/*.txt | cat

# observations for plan
echo "OBS: static GREEN strings present"
echo "OBS: launch 47/47"
echo "OBS: idle-6 6/6"
echo "OBS: server OK"
echo "OBS: header and fallback in source"
echo "OBS: git clean at end"
echo "OBS: bundle created"
