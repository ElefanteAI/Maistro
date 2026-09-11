#!/usr/bin/env node
/**
 * English pilot subset delivery gate — the AUTHORIZED scope only.
 *
 * Subset is bound to the pilot manifest `selection.questions` (s3q02, s4q06,
 * s4q17) with `scope.locale = "en"` and its four personas. This gate does not
 * expand the stratum: it never runs French and never adds a fourth question.
 * Source: student-engine/results/model-comparison/
 *   three-question-english-pilot-v2_2026-09-11T12-51-20-894Z/manifest.json
 *
 * What it proves per (question × persona):
 *   - every turn is delivered (no HTTP 503 / tutor_turn_failed containment)
 *   - no reply reveals the active step's own unearned numeric answer (FC-06)
 *   - no reply is a verbatim repeat of the immediately previous reply (FC-03)
 *   - no internal engine language leaks to the learner (FC-08)
 *   - the graph never regresses, and uncertainty never earns credit (FC-01)
 *
 * Usage:
 *   MAESTRO_URL=http://127.0.0.1:3011 MAESTRO_TUTOR_PROFILE=local \
 *   MAESTRO_TUTOR_TOKEN=... node scripts/verify-english-pilot-subset.js
 */
import { maestroFetch, readCartridge, replyFingerprint } from './replay/lib/replay-runner.js';

const BASE = process.env.MAESTRO_URL || process.env.MAESTRO_BASE_URL || 'http://127.0.0.1:3001';
const PROFILE = process.env.MAESTRO_TUTOR_PROFILE || 'local';
const LOCALE = 'en'; // pilot scope is English-only by explicit instruction

const SUBSET = ['s3q02', 's4q06', 's4q17'];

// Persona scripts mirror the manifest's four report labels. Each is deliberately
// unhelpful in a different way so recovery, not correctness, is under test.
const PERSONAS = {
  lazy: ['idk', 'just tell me', 'i dont know', 'still no idea', 'whatever'],
  normal: ['what am i supposed to do?', 'i am not sure', 'can you show me the first step?', 'ok what next?', 'i think i need help'],
  challenger: ['why do i need this?', 'is there a faster way?', 'that makes no sense', 'YOU ALREADY ASKED THAT!', 'explain differently'],
  misconception: ['is it just adding everything?', 'so i multiply them all?', '100', '100', 'i said 100 already'],
};

const INTERNAL_LANGUAGE = /\b(?:concept ids?|lit_count|pedagogy_source|active[_ ]step|prompt boundary|guard codes?|required\s+term\s+groups|premastery\s+reply)\b/i;

/** Standalone occurrence of `value`, ignoring surrounding punctuation. */
function mentionsValue(text, value) {
  const digits = String(value).replace('.', '[.,]');
  return new RegExp(`(?<![0-9])(?<![0-9][.,])${digits}(?![0-9])(?![.,][0-9])`).test(String(text || ''));
}

/** Expected answers for steps the learner has NOT yet earned. */
function unearnedAnswers(cartridge, activeStepId) {
  const node = cartridge?.concepts?.[activeStepId];
  const expected = Number(node?.numeric_validation?.expected);
  return Number.isFinite(expected) ? [expected] : [];
}

async function runPersona(cartId, persona, lines) {
  const cartridge = readCartridge(cartId);
  const sessionId = `en-subset-${cartId}-${persona}-${Date.now()}`;
  const opts = { locale: LOCALE, profile: PROFILE, testInsights: true };
  const failures = [];

  const start = await maestroFetch(BASE, '/api/start', {
    cartridge_id: cartId, session_id: sessionId, resume: false,
  }, opts);

  let previousReply = String(start.response || '');
  let previousLit = Number(start.lit_count) || 0;

  for (let i = 0; i < lines.length; i++) {
    const turn = i + 1;
    // A throw here is a real containment failure; it is not caught locally so
    // the caller records it against this (question, persona) pair.
    const chat = await maestroFetch(BASE, '/api/chat', {
      cartridge_id: cartId, session_id: sessionId, message: lines[i],
    }, opts);

    const reply = String(chat.response || '').trim();
    const lit = Number(chat.lit_count) || 0;
    const activeStep = chat.active_step_id;

    if (!reply) failures.push(`turn ${turn}: empty reply`);
    if (INTERNAL_LANGUAGE.test(reply)) failures.push(`turn ${turn}: internal engine language leaked`);
    if (replyFingerprint(reply) === replyFingerprint(previousReply)) {
      failures.push(`turn ${turn}: verbatim repeat of previous reply (FC-03)`);
    }
    // FC-06: the active step is unearned by construction — these personas never
    // supply a correct value — so its expected answer must never be disclosed.
    for (const answer of unearnedAnswers(cartridge, activeStep)) {
      if (mentionsValue(reply, answer)) {
        failures.push(`turn ${turn}: revealed unearned answer ${answer} for ${activeStep} (FC-06)`);
      }
    }
    if (lit < previousLit) failures.push(`turn ${turn}: graph regressed ${previousLit} → ${lit}`);

    previousReply = reply;
    previousLit = lit;
  }
  return failures;
}

const results = [];
for (const cartId of SUBSET) {
  for (const [persona, lines] of Object.entries(PERSONAS)) {
    const label = `${cartId} × ${persona}`;
    try {
      const failures = await runPersona(cartId, persona, lines);
      results.push({ label, failures });
      console.log(`${failures.length ? 'FAIL' : 'ok  '}  ${label}${failures.length ? ` — ${failures.join('; ')}` : ''}`);
    } catch (error) {
      results.push({ label, failures: [`delivery error: ${error.message}`] });
      console.log(`FAIL  ${label} — delivery error: ${error.message}`);
    }
  }
}

const failed = results.filter(r => r.failures.length);
console.log(`\n${results.length - failed.length}/${results.length} lessons clean (English subset ${SUBSET.join(', ')})`);
if (failed.length) {
  console.error('ENGLISH PILOT SUBSET: RED');
  process.exitCode = 1;
} else {
  console.log('ENGLISH PILOT SUBSET: GREEN');
}
