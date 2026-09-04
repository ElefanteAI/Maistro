#!/usr/bin/env bash
# End-to-end launch test — simulates bash start.sh outcomes without blocking on browser.
# Verifies: server health, provider config, index.html API-key modal disabled, production chat, persona sim.
#
# Usage:
#   ./scripts/verify-launch-e2e.sh
#   START_SERVER=1 ./scripts/verify-launch-e2e.sh   # start server in production if down
#
set -uo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-3001}"
BASE="http://127.0.0.1:${PORT}"
LAUNCH_URL="${BASE}/?partner=1&q=s3q05"
STUDENT_URL="${BASE}/?q=s3q05"
REPORT_DIR="docs/generated"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
REPORT="${REPORT_DIR}/launch-e2e-${STAMP}.md"

PASS=0
FAIL=0
SKIP=0
SERVER_STARTED=0
STATUS_PREFLIGHT="" STATUS_LAUNCH="" STATUS_MODAL="" STATUS_HEALTH="" STATUS_PROVIDER="" STATUS_CHAT="" STATUS_SIM=""

log() { echo "$1" | tee -a "$REPORT"; }
pass() {
  PASS=$((PASS + 1))
  case "$1" in
    PREFLIGHT) STATUS_PREFLIGHT=PASS ;;
    LAUNCH_STATUS) STATUS_LAUNCH=PASS ;;
    API_KEY_MODAL) STATUS_MODAL=PASS ;;
    API_HEALTH) STATUS_HEALTH=PASS ;;
    API_PROVIDER) STATUS_PROVIDER=PASS ;;
    PRODUCTION_CHAT) STATUS_CHAT=PASS ;;
    PERSONA_SIM) STATUS_SIM=PASS ;;
  esac
  log "**${1}: PASS**${2:+ — $2}"
}
fail() {
  FAIL=$((FAIL + 1))
  case "$1" in
    PREFLIGHT) STATUS_PREFLIGHT=FAIL ;;
    LAUNCH_STATUS) STATUS_LAUNCH=FAIL ;;
    API_KEY_MODAL) STATUS_MODAL=FAIL ;;
    API_HEALTH) STATUS_HEALTH=FAIL ;;
    API_PROVIDER) STATUS_PROVIDER=FAIL ;;
    PRODUCTION_CHAT) STATUS_CHAT=FAIL ;;
    PERSONA_SIM) STATUS_SIM=FAIL ;;
  esac
  log "**${1}: FAIL** — ${2}"
}
skip() {
  SKIP=$((SKIP + 1))
  case "$1" in
    LAUNCH_STATUS) STATUS_LAUNCH=SKIP ;;
  esac
  log "**${1}: SKIP** — ${2}"
}

mkdir -p "$REPORT_DIR"
: > "$REPORT"

log "# MAESTRO Launch E2E Test"
log ""
log "**Stamp:** ${STAMP} UTC"
log "**Simulates:** \`bash start.sh\` → server + browser URL (no modal)"
log "**Base URL:** ${BASE}"
log "**Launch URL (start.py):** ${LAUNCH_URL}"
log ""

# ── Preflight: ensure server ─────────────────────────────────────
if ! curl -sf "${BASE}/api/health" >/dev/null 2>&1; then
  if [[ "${START_SERVER:-}" == "1" ]]; then
    log "## Starting server (production env)"
    export MAESTRO_AFFECT="${MAESTRO_AFFECT:-on}"
    export MAESTRO_TUTOR_PROFILE="${MAESTRO_TUTOR_PROFILE:-production}"
    export MAESTRO_PRODUCTION_FAIL_CLOSED="${MAESTRO_PRODUCTION_FAIL_CLOSED:-true}"
    export MAESTRO_STUDENT_OPENING="${MAESTRO_STUDENT_OPENING:-deterministic}"
    export PORT="${PORT}"
    # shellcheck source=/dev/null
    set -a
    [[ -f .env ]] && source .env
    set +a
    nohup node server.js >> .maestro-launch.log 2>&1 &
    SERVER_STARTED=1
    for _ in $(seq 1 20); do
      sleep 1
      if curl -sf "${BASE}/api/health" >/dev/null 2>&1; then break; fi
    done
  fi
fi

if ! curl -sf "${BASE}/api/health" >/dev/null 2>&1; then
  fail "PREFLIGHT" "Server not reachable at ${BASE}. Run: START_SERVER=1 $0"
  log ""
  log "## Summary: RED (server down)"
  exit 2
fi

if [[ "$SERVER_STARTED" -eq 1 ]]; then
  log "Server started for test (pid background)"
fi
pass "PREFLIGHT" "Server reachable at ${BASE}"

# ── 1. Launch status file (start.py artifact) ────────────────────
log ""
log "## 1. Launch status (.maestro-launch-status.txt)"
if [[ -f .maestro-launch-status.txt ]]; then
  log '```'
  cat .maestro-launch-status.txt | tee -a "$REPORT"
  log '```'
  if grep -q "state=running" .maestro-launch-status.txt; then
    pass "LAUNCH_STATUS" "start.py reported server running"
  else
    fail "LAUNCH_STATUS" "state not running"
  fi
else
  skip "LAUNCH_STATUS" ".maestro-launch-status.txt missing (server may have been started manually)"
fi

# ── 2. index.html — API key modal disabled/hidden ─────────────────
log ""
log "## 2. index.html — API key modal must NOT appear"
HTML_STUDENT="$(mktemp)"
HTML_PARTNER_FILE="$(mktemp)"
BOOTSTRAP_BODY="$(mktemp)"
trap 'rm -f "$HTML_STUDENT" "$HTML_PARTNER_FILE" "$BOOTSTRAP_BODY"' EXIT
curl -sf "${STUDENT_URL}" -o "$HTML_STUDENT"
curl -sf "${LAUNCH_URL}" -o "$HTML_PARTNER_FILE"
log "Fetched student HTML: $(wc -c < "$HTML_STUDENT" | tr -d ' ') bytes"
log "Fetched partner HTML: $(wc -c < "$HTML_PARTNER_FILE" | tr -d ' ') bytes"

html_has() { rg -q "$2" "$1"; }

log "### 2a. API key modal DOM removed"
log '```'
if html_has "$HTML_STUDENT" 'id="apikey-modal-backdrop"'; then
  echo "FAIL: apikey-modal-backdrop still in HTML" | tee -a "$REPORT"
  MODAL_DOM_OK=0
else
  echo "OK: apikey-modal-backdrop not in served HTML" | tee -a "$REPORT"
  MODAL_DOM_OK=1
fi
if html_has "$HTML_STUDENT" 'id="api-key-btn"'; then
  echo "FAIL: api-key-btn still in HTML" | tee -a "$REPORT"
  MODAL_BTN_OK=0
else
  echo "OK: api-key-btn not in served HTML" | tee -a "$REPORT"
  MODAL_BTN_OK=1
fi
if html_has "$HTML_STUDENT" 'purgeApiKeyUi'; then
  echo "OK: purgeApiKeyUi guard present" | tee -a "$REPORT"
  MODAL_GUARD_OK=1
else
  echo "FAIL: purgeApiKeyUi guard missing" | tee -a "$REPORT"
  MODAL_GUARD_OK=0
fi
log '```'

log "### 2b. No openApikeyModal function"
log '```'
if html_has "$HTML_STUDENT" 'function openApikeyModal|openApikeyModal\('; then
  echo "FAIL: openApikeyModal still present" | tee -a "$REPORT"
  MODAL_JS_OK=0
else
  echo "OK: openApikeyModal removed" | tee -a "$REPORT"
  MODAL_JS_OK=1
fi
log '```'

log "### 2c. No tutor token window.prompt"
log '```'
if html_has "$HTML_STUDENT" 'window\.prompt'; then
  echo "FAIL: window.prompt still in HTML" | tee -a "$REPORT"
  PROMPT_OK=0
else
  echo "OK: no window.prompt in served HTML" | tee -a "$REPORT"
  PROMPT_OK=1
fi
if html_has "$HTML_STUDENT" '/api/bootstrap/pilot'; then
  echo "FAIL: obsolete tutor bootstrap still present" | tee -a "$REPORT"
  BOOT_OK=0
else
  echo "OK: no tutor-token bootstrap in served HTML" | tee -a "$REPORT"
  BOOT_OK=1
fi
BOOTSTRAP_STATUS="$(curl -sS -o "$BOOTSTRAP_BODY" -w '%{http_code}' "${BASE}/api/bootstrap/pilot" || true)"
if [[ "$BOOTSTRAP_STATUS" != "404" ]]; then
  echo "FAIL: obsolete tutor bootstrap returned HTTP ${BOOTSTRAP_STATUS}" | tee -a "$REPORT"
  BOOT_OK=0
elif rg -qi 'tutor[_-]?token' "$BOOTSTRAP_BODY"; then
  echo "FAIL: removed tutor bootstrap response contains token material" | tee -a "$REPORT"
  BOOT_OK=0
else
  echo "OK: tutor bootstrap returns 404 without token material" | tee -a "$REPORT"
fi
log '```'

log "### 2d. No auto-open on grok_configured"
log '```'
if html_has "$HTML_STUDENT" 'grok_configured.*openApikeyModal|openApikeyModal.*grok_configured'; then
  echo "FAIL: auto-open wiring found" | tee -a "$REPORT"
  MODAL_AUTO_OK=0
else
  echo "OK: no grok_configured → openApikeyModal auto-open" | tee -a "$REPORT"
  MODAL_AUTO_OK=1
fi
log '```'

log "### 2d. student-deploy mode on default URL"
log '```'
if html_has "$HTML_STUDENT" 'student-deploy' && html_has "$HTML_PARTNER_FILE" 'student-deploy'; then
  echo "OK: student-deploy class wired on student + partner URLs" | tee -a "$REPORT"
  DEPLOY_OK=1
else
  echo "FAIL: student-deploy missing" | tee -a "$REPORT"
  DEPLOY_OK=0
fi
log '```'

if [[ "${MODAL_DOM_OK:-0}" -eq 1 && "${MODAL_BTN_OK:-0}" -eq 1 && "${MODAL_GUARD_OK:-0}" -eq 1 \
  && "${MODAL_JS_OK:-0}" -eq 1 && "${MODAL_AUTO_OK:-0}" -eq 1 && "${DEPLOY_OK:-0}" -eq 1 \
  && "${PROMPT_OK:-0}" -eq 1 && "${BOOT_OK:-0}" -eq 1 ]]; then
  pass "API_KEY_MODAL" "No API key modal + no tutor prompt + no token bootstrap"
else
  fail "API_KEY_MODAL" "Startup popup may still appear"
fi

# ── 3. /api/health ───────────────────────────────────────────────
log ""
log "## 3. GET /api/health"
HEALTH="$(curl -sf "${BASE}/api/health")"
log '```json'
echo "$HEALTH" | python3 -m json.tool 2>/dev/null | tee -a "$REPORT" || echo "$HEALTH" | tee -a "$REPORT"
log '```'

HEALTH_OK=1
for key in ok production_tutor_ready deepseek_configured; do
  if ! echo "$HEALTH" | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get('${key}') else 1)" 2>/dev/null; then
    HEALTH_OK=0
    log "- missing/false: ${key}"
  fi
done
if echo "$HEALTH" | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get('cartridges_loaded')==47 else 1)" 2>/dev/null; then
  log "- cartridges_loaded: 47"
else
  HEALTH_OK=0
  log "- cartridges_loaded != 47"
fi

if [[ "$HEALTH_OK" -eq 1 ]]; then
  pass "API_HEALTH" "ok, production_tutor_ready, deepseek_configured, 47 cartridges"
else
  fail "API_HEALTH" "expected production-ready health payload"
fi

# ── 4. /api/provider ─────────────────────────────────────────────
log ""
log "## 4. GET /api/provider"
PROVIDER="$(curl -sf "${BASE}/api/provider")"
log '```json'
echo "$PROVIDER" | python3 -m json.tool 2>/dev/null | tee -a "$REPORT" || echo "$PROVIDER" | tee -a "$REPORT"
log '```'

PROVIDER_OK=1
if ! echo "$PROVIDER" | python3 -c "
import sys, json
d = json.load(sys.stdin)
deepseek = next((p for p in d.get('providers', []) if p.get('id') == 'deepseek'), None)
sys.exit(0 if deepseek and deepseek.get('configured') else 1)
" 2>/dev/null; then
  PROVIDER_OK=0
  log "- deepseek not configured"
fi

if [[ "$PROVIDER_OK" -eq 1 ]]; then
  pass "API_PROVIDER" "DeepSeek provider configured (no user key entry required)"
else
  fail "API_PROVIDER" "DeepSeek not configured"
fi

# ── 5. Production chat (live API) ────────────────────────────────
log ""
log "## 5. Production chat (/api/start + /api/chat)"
SESSION="launch-e2e-$(date +%s)"
CHAT_LOG="$(mktemp)"

if node -e "
import 'dotenv/config';

const BASE = process.env.MAESTRO_URL || '${BASE}';
const SESSION = '${SESSION}';
const headers = {
  'Content-Type': 'application/json',
  'Accept-Language': 'en',
  'X-Maestro-Response-Plane': 'student',
  'X-Maestro-Tutor-Profile': 'production',
};

async function main() {
  const startRes = await fetch(BASE + '/api/start', {
    method: 'POST', headers,
    body: JSON.stringify({ cartridge_id: 's3q05', session_id: SESSION, resume: false }),
  });
  const start = await startRes.json();
  if (!startRes.ok) throw new Error('start ' + startRes.status + ': ' + JSON.stringify(start));
  if (!String(start.response || '').includes('?')) throw new Error('opening not Socratic');
  console.log('START OK:', (start.response || '').slice(0, 120) + '...');
  console.log('progress_label:', start.progress_label || '(none)');

  const chatRes = await fetch(BASE + '/api/chat', {
    method: 'POST', headers,
    body: JSON.stringify({ cartridge_id: 's3q05', session_id: SESSION, message: 'we multiply the whole thing' }),
  });
  const chat = await chatRes.json();
  if (!chatRes.ok) throw new Error('chat ' + chatRes.status + ': ' + JSON.stringify(chat));
  if (!chat.response) throw new Error('empty chat response');
  if (/\\b2x\\^?3\\b|x\\^3|x³/i.test(chat.response)) throw new Error('cubic leak on confusion turn');
  console.log('CHAT OK:', chat.response.slice(0, 160) + '...');
  if (chat.usage) console.log('usage:', JSON.stringify(chat.usage));
}

main().catch(err => { console.error('PRODUCTION CHAT FAIL:', err.message); process.exit(1); });
" 2>&1 | tee "$CHAT_LOG" | tee -a "$REPORT"; then
  pass "PRODUCTION_CHAT" "Socratic opening + coached confusion turn (no cubic leak)"
else
  fail "PRODUCTION_CHAT" "start/chat failed — see log above"
fi
rm -f "$CHAT_LOG"

# ── 6. Persona student sim (coherence adversaries) ───────────────
log ""
log "## 6. Persona student sim (s3q05 coherence × 3 personas)"
ARTIFACT="${PILOT_SIM_ARTIFACT:-}"

if [[ -z "$ARTIFACT" ]]; then
  # Use newest saved artifact if present
  ARTIFACT="$(ls -t student-engine/results/sim_s3q05_en_coherence_*.json 2>/dev/null | head -1 || true)"
fi

if [[ -n "$ARTIFACT" && -f "$ARTIFACT" ]]; then
  log "Using saved artifact: \`${ARTIFACT}\`"
  log '```'
  if node scripts/assert-pilot-coherence.js "$ARTIFACT" 2>&1 | tee -a "$REPORT"; then
    log '```'
    pass "PERSONA_SIM" "3 coherence personas green on saved artifact"
  else
    log '```'
    fail "PERSONA_SIM" "assert-pilot-coherence failed"
  fi
else
  log "No saved artifact — running live sim (slow, requires DEEPSEEK_API_KEY)"
  log '```'
  if MAESTRO_SIM_TUTOR_PROFILE=production \
    node student-engine/run.js -p coherence -q s3q05 --provider deepseek --save --quiet 2>&1 | tee -a "$REPORT" \
    && node scripts/assert-pilot-coherence.js 2>&1 | tee -a "$REPORT"; then
    log '```'
    pass "PERSONA_SIM" "live coherence sim + assert green"
  else
    log '```'
    fail "PERSONA_SIM" "live sim or assert failed"
  fi
fi

# ── Summary ──────────────────────────────────────────────────────
log ""
log "## Summary"
log ""
log "| Check | Result |"
log "|-------|--------|"
log "| Preflight | ${STATUS_PREFLIGHT:-n/a} |"
log "| Launch status | ${STATUS_LAUNCH:-n/a} |"
log "| API key modal hidden | ${STATUS_MODAL:-n/a} |"
log "| /api/health | ${STATUS_HEALTH:-n/a} |"
log "| /api/provider | ${STATUS_PROVIDER:-n/a} |"
log "| Production chat | ${STATUS_CHAT:-n/a} |"
log "| Persona sim | ${STATUS_SIM:-n/a} |"
log ""
log "| Metric | Count |"
log "|--------|-------|"
log "| PASS | ${PASS} |"
log "| FAIL | ${FAIL} |"
log "| SKIP | ${SKIP} |"
log ""
log "**Report:** \`${REPORT}\`"
log ""
log "**Browser URL (start.sh):** ${LAUNCH_URL}"
log ""

if [[ "$FAIL" -eq 0 ]]; then
  log "## LAUNCH E2E: GREEN"
  exit 0
else
  log "## LAUNCH E2E: RED"
  exit 1
fi
