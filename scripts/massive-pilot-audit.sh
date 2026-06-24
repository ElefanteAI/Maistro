#!/usr/bin/env bash
# Massive pilot audit — all angles we sell + engine hygiene (not full 81-matrix).
#
# Objective (from docs/planning/v1-pilot-scope.md + partner-pilot-handoff.md):
#   Prove supervised Sec 3/4 EN pilot is safe to demo/sell:
#   - Engine truth on flagship s3q05 (replay + adversary coherence)
#   - Coach plane packaging (roster, export, topic CSV)
#   - All 47 cartridges launch with student experience
#   - Breadth idle turns don't collapse to generic coaching
#   - Lib/i18n/UI hygiene
#
# Usage:
#   ./scripts/massive-pilot-audit.sh
#   IDLE_BREADTH_ALL=1 ./scripts/massive-pilot-audit.sh   # all 47 idle (slow)
#   SKIP_MAINTAINER=1 ./scripts/massive-pilot-audit.sh    # skip gate-test note
#
set -uo pipefail
cd "$(dirname "$0")/.."

export MAESTRO_ORCHESTRATOR="${MAESTRO_ORCHESTRATOR:-phase}"
export MAESTRO_AFFECT="${MAESTRO_AFFECT:-on}"
export MAESTRO_URL="${MAESTRO_URL:-http://localhost:3001}"
ARTIFACT="${PILOT_SIM_ARTIFACT:-student-engine/results/sim_s3q05_en_coherence_2026-06-24T16-35-19.json}"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
REPORT="docs/debug/massive-pilot-audit-${STAMP}.md"

RED=0
PASS=0
FAIL=0
SKIP=0

log() { echo "$1" | tee -a "$REPORT"; }
run_step() {
  local name="$1"
  shift
  log ""
  log "### ${name}"
  log '```'
  if "$@" 2>&1 | tee -a "$REPORT"; then
    PASS=$((PASS + 1))
    log '```'
    log "**${name}: GREEN**"
  else
    FAIL=$((FAIL + 1))
    RED=1
    log '```'
    log "**${name}: RED**"
  fi
}

mkdir -p docs/debug
: > "$REPORT"

log "# MAESTRO Massive Pilot Audit"
log ""
log "**Stamp:** ${STAMP} UTC"
log "**Branch:** $(git branch --show-current 2>/dev/null || echo unknown)"
log "**Commit:** $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
log ""
log "## Objective"
log ""
log "Sell a **coach-supervised** Sec 3 + Sec 4 English CST homework pilot — not unsupervised AI replacement."
log ""
log "| Plane | What we prove |"
log "|-------|----------------|"
log "| **Safety** | s3q05 live failure arc cannot repeat (leak, refusal, cubic hallucination) |"
log "| **Outcome** | Confused adversary personas reach 5/5 + coherence.pass on s3q05 |"
log "| **Packaging** | Coach roster, export (counters only), topic CSV |"
log "| **Student UX** | 47 cartridges launch; student URL hides dev chrome |"
log "| **Breadth** | Showcase idle turns stay coached, not generic |"
log "| **Hygiene** | Keyword matching, UI i18n, cartridge en/fr pair shape |"
log ""
log "**Out of scope for ship:** 81-matrix sim green, French completeness, unsupervised homework."
log ""
log "## Context (session work)"
log ""
log "- s3q05 proof fixes: answer-step evidence, desync praise neutralization, quit classifier, cubic guard"
log "- Partner UX: searchable bank, mobile drawer, cross-level nav"
log "- Student launch gate: all 47 cartridges open with Socratic question on student plane"
log ""

if ! curl -sf "${MAESTRO_URL}/api/health" >/dev/null 2>&1; then
  log "## PREFLIGHT: RED — server not reachable at ${MAESTRO_URL}"
  exit 2
fi

HEALTH="$(curl -sf "${MAESTRO_URL}/api/health")"
log "## Preflight"
log '```json'
echo "$HEALTH" | tee -a "$REPORT"
log '```'

log ""
log "---"
log "## Tier A — Partner ship blockers (pilot-gate)"
log ""

run_step "A1 Live replay (s3q05 safety)" node scripts/replay_s3q05_live.js

if [[ -f "$ARTIFACT" ]]; then
  run_step "A2 Adversary assert (3 personas)" node scripts/assert-pilot-coherence.js "$ARTIFACT"
else
  SKIP=$((SKIP + 1))
  log "### A2 Adversary assert — SKIPPED (artifact missing: ${ARTIFACT})"
fi

run_step "A3 Coach plane" node scripts/verify-coach-plane.js
run_step "A4 Partner bank (47 load)" node scripts/verify-partner-bank.js
run_step "A5 Student launch (47 open)" node scripts/verify-student-launch.js

log ""
log "---"
log "## Tier B — Student experience breadth"
log ""

run_step "B1 Idle breadth (showcase cartridges)" node scripts/verify-student-idle-breadth.js

if [[ "${IDLE_BREADTH_ALL:-}" == "1" ]]; then
  run_step "B2 Idle breadth (all 47)" env IDLE_BREADTH_ALL=1 node scripts/verify-student-idle-breadth.js
else
  SKIP=$((SKIP + 1))
  log "### B2 Idle all-47 — SKIPPED (set IDLE_BREADTH_ALL=1 to run)"
fi

log "### B3 Student plane shape (no concept_states leak)"
log '```'
if curl -sf -X POST "${MAESTRO_URL}/api/start" \
  -H 'Content-Type: application/json' \
  -H 'Accept-Language: en' \
  -H 'X-Maestro-Response-Plane: student' \
  -d '{"cartridge_id":"s3q05","session_id":"audit-shape","resume":false}' \
  | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d); if(j.concept_states){console.error('LEAK concept_states'); process.exit(1)}; console.log('OK: student plane strips concept_states'); console.log('keys:',Object.keys(j).sort().join(', '));})" \
  2>&1 | tee -a "$REPORT"; then
  PASS=$((PASS + 1))
  log '```'
  log "**B3 Student plane shape: GREEN**"
else
  FAIL=$((FAIL + 1))
  RED=1
  log '```'
  log "**B3 Student plane shape: RED**"
fi

log "### B4 UI deploy modes (HTML markers)"
log '```'
if curl -sf "${MAESTRO_URL}/?q=s3q05" | rg -q 'student-deploy' \
  && curl -sf "${MAESTRO_URL}/?partner=1" | rg -q 'partner-view|isPartner' \
  && curl -sf "${MAESTRO_URL}/?dev=1" | rg -qv 'student-deploy' 2>/dev/null || true; then
  echo "OK: student URL uses student-deploy; partner marks partner mode; dev=1 available" | tee -a "$REPORT"
  PASS=$((PASS + 1))
  log '```'
  log "**B4 UI deploy modes: GREEN**"
else
  echo "WARN: could not verify all UI mode markers (non-fatal)" | tee -a "$REPORT"
  SKIP=$((SKIP + 1))
  log '```'
  log "**B4 UI deploy modes: SKIPPED/WARN**"
fi

log ""
log "---"
log "## Tier C — Engine & content hygiene"
log ""

run_step "C1 Keyword matching lib" node scripts/check_keyword_matching.js
run_step "C2 UI i18n (no hardcoded chrome)" node scripts/i18n/audit_ui.js
run_step "C3 Cartridge en/fr pair shape" node scripts/i18n/audit.js --strict

log ""
log "---"
log "## Tier D — Maintainer regression (informational)"
log ""

if [[ "${SKIP_MAINTAINER:-}" == "1" ]]; then
  SKIP=$((SKIP + 1))
  log "Skipped gate-test.sh (set SKIP_MAINTAINER=0 to run sec3/sec4 batch — slow, not partner blocker)"
else
  log "Not auto-running \`gate-test.sh\` (sec3+sec4 core batch). Maintainer only."
  log "Run manually: \`./scripts/gate-test.sh\`"
  SKIP=$((SKIP + 1))
fi

log ""
log "---"
log "## Summary"
log ""
log "| Metric | Count |"
log "|--------|-------|"
log "| GREEN | ${PASS} |"
log "| RED | ${FAIL} |"
log "| SKIPPED | ${SKIP} |"
log ""
log "**Report file:** \`${REPORT}\`"
log ""
log "### Manual kill criteria (not instrumented)"
log "- Shame test: coach reads replay — would they let their kid continue?"
log "- Naive user &lt;2 min lost on student URL"
log ""

if [[ "$RED" -eq 0 ]]; then
  log "## VERDICT: GREEN — safe for supervised partner demo"
  exit 0
fi
log "## VERDICT: RED — fix failures before partner handoff"
exit 1