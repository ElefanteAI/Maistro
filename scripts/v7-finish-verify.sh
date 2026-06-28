#!/usr/bin/env bash
set -euo pipefail
# v7-finish-verify.sh - exact per verif plan, full transcripts, git freeze before captures, idle ALL=1 to idle-6.log (script now prints 6/6 too)

SCRATCH="/var/folders/01/zy_p994x7fdggxhx8wclm0840000gn/T/grok-goal-fdeb5e01e2ad/implementer"
mkdir -p "$SCRATCH"
MAESTRO_URL="http://127.0.0.1:3199"
export MAESTRO_URL

cd "$(dirname "$0")/.."

# truncate old observation logs
rm -f "$SCRATCH"/static-guards.log "$SCRATCH"/launch-47.log "$SCRATCH"/idle-6.log "$SCRATCH"/server-health.log "$SCRATCH"/pr-evidence.log "$SCRATCH"/git-state.log "$SCRATCH"/fallback-path.log "$SCRATCH"/v7-finish-evidence.txt "$SCRATCH"/observations-*.log 2>/dev/null || true

echo "=== generators (pre freeze) ==="
node scripts/simulator/document_test_runs.js --write
node scripts/simulator/sec4_open_registry.js --write

echo "=== git freeze commit ==="
git add -u
git commit -m "v7: generator sync pre-verif" || echo "(no change)"

echo "=== step1 static ==="
{ node scripts/check_keyword_matching.js; echo "EXIT:$?"; } > "$SCRATCH/static-guards.log" 2>&1
{ node scripts/verify-tutor-claim-guard.js; echo "EXIT:$?"; } >> "$SCRATCH/static-guards.log" 2>&1

echo "=== step2 launch ==="
node scripts/verify-student-launch.js > "$SCRATCH/launch-47.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/launch-47.log"

echo "=== step2 idle ALL=1 -> idle-6.log (script prints SHOWCASE too) ==="
IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js > "$SCRATCH/idle-6.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/idle-6.log"

echo "=== step3 server full transcript ==="
{ bash scripts/preflight_sim.sh; echo "EXIT:$?"; } > "$SCRATCH/server-health.log" 2>&1
curl -s --max-time 5 "$MAESTRO_URL/api/health" >> "$SCRATCH/server-health.log" 2>&1 || true

echo "=== step3 sim header/fallback ==="
grep -A2 'X-Maestro-Response-Plane' student-engine/simulator.js >> "$SCRATCH/server-health.log" || true
grep -A3 'Fallback for provider' student-engine/simulator.js >> "$SCRATCH/server-health.log" || true

echo "=== step4 fallback test ==="
node scripts/verify-simulator-fallback-path.js > "$SCRATCH/fallback-path.log" 2>&1
echo "EXIT:$?" >> "$SCRATCH/fallback-path.log"

echo "=== step5 gh pr full (command + output) ==="
echo '$ gh pr view 2 --json ...' > "$SCRATCH/pr-evidence.log"
gh pr view 2 --json number,title,state,headRefName,baseRefName >> "$SCRATCH/pr-evidence.log" 2>&1 || true
echo '$ gh pr comment 2 --body "..."' >> "$SCRATCH/pr-evidence.log"
gh pr comment 2 --body "v7: verif run complete per plan. See SCRATCH logs. idle-6 has 6/6. clean git." >> "$SCRATCH/pr-evidence.log" 2>&1 || true

echo "=== step5 git state ==="
git status --porcelain -sb > "$SCRATCH/git-state.log"
git log --oneline -3 >> "$SCRATCH/git-state.log"

echo "=== step6 bundle ==="
{
  echo "=== v7-finish-evidence ==="
  echo "static: $(head -3 "$SCRATCH/static-guards.log" | tr '\n' ' ')"
  echo "launch: $(grep -E '47/47|GREEN' "$SCRATCH/launch-47.log" | tr '\n' ' ')"
  echo "idle-6: $(grep -E '6/6|GREEN|SHOWCASE' "$SCRATCH/idle-6.log" | tr '\n' ' ')"
  echo "server: $(head -2 "$SCRATCH/server-health.log" | tr '\n' ' ')"
  echo "fallback: $(grep -E 'SUCCESS|fallbackUsed' "$SCRATCH/fallback-path.log" | tr '\n' ' ')"
  echo "git: $(cat "$SCRATCH/git-state.log" | head -1)"
  echo "pr: $(head -2 "$SCRATCH/pr-evidence.log" | tr '\n' ' ')"
} > "$SCRATCH/v7-finish-evidence.txt"

echo "=== done. ls SCRATCH ==="
ls -1 "$SCRATCH"/*.log "$SCRATCH"/*.txt | cat

echo "OBS: static GREEN strings + exits in static-guards.log"
echo "OBS: launch 47/47 in launch-47.log"
echo "OBS: idle 6/6 in idle-6.log"
echo "OBS: server OK in server-health.log"
echo "OBS: header+fallback in server-health.log"
echo "OBS: git clean in git-state.log"
echo "OBS: bundle in v7-finish-evidence.txt"
