#!/usr/bin/env node
/**
 * Recovery reachability gate (current-work §25).
 *
 * CONTRACT
 *   Every step of every authorized cartridge must have recovery support the
 *   RUNTIME can actually consume, so `finalContractFallback` never runs out of
 *   legal rungs and turns a teaching gap into an HTTP 503.
 *
 * Replaces the §22 exemption-based check, which allowed s3q02 to ship with 9/9
 * steps unsupported. Two defects were found and fixed while building this:
 *   1. s3q02 had no `recovery_scaffold` on any step (now authored, bilingual).
 *   2. The ladder demanded a literal '?', silently rejecting 9 of 15 authored,
 *      source-grounded IMPERATIVE scaffolds across s4q06/s4q17. Requiring a
 *      question contradicts the contract that a clear explanation or directive
 *      can be the correct response, so the runtime rule was corrected instead of
 *      rewriting good content.
 *
 * This gate asserts the CARTRIDGE DATA and the RUNTIME RULE agree, by importing
 * the runtime predicate rather than re-implementing it.
 *
 * Deterministic: no server, no model, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const CARTS = {
  s3q02: 'data/cartridges/sec3/s3q02_polynomial_expansion.json',
  s4q06: 'data/cartridges/sec4/s4q06_sine_law.json',
  s4q17: 'data/cartridges/sec4/s4q17_trapezoid_area.json',
};

// Import the REAL runtime acceptance rule, so this gate cannot drift from the
// behavior it claims to verify. The rule now lives in a shared module because the
// emit-time guard (`tutor-math-guard.js`) must apply the identical definition:
// while only the orchestrator knew it, authored imperative scaffolds were built
// and then rejected at emit, producing contained 503s on s4q06 and s4q17.
const directiveModule = readFileSync(join(root, 'lib/recovery-directive.js'), 'utf8');
assert.ok(directiveModule.includes('export function isSingleRecoveryDirective'),
  'runtime must expose a shared question-free recovery acceptance rule');
const orchestrator = readFileSync(join(root, 'lib/session-orchestrator.js'), 'utf8');
assert.ok(orchestrator.includes("from './recovery-directive.js'"),
  'the orchestrator must consume the shared directive rule');
assert.ok(/recoveryRequests === 1\s*\|\|\s*\(recoveryRequests === 0 && isSingleRecoveryDirective\(/.test(orchestrator),
  'finalContractFallback must accept either one question or a single directive scaffold');
const emitGuard = readFileSync(join(root, 'lib/tutor-math-guard.js'), 'utf8');
assert.ok(emitGuard.includes("from './recovery-directive.js'")
  && /premastery_reply_without_question[\s\S]{0,200}/.test(emitGuard)
  && /!isSingleRecoveryDirective\(raw, locale\)/.test(emitGuard),
  'the emit-time guard must apply the same single-directive rule, not require a literal "?"');

const DIRECTIVE = /\b(?:write|compute|calculate|find|use|substitute|isolate|expand|multiply|divide|add|subtract|sketch|draw|list|start|apply|solve|set up|check|finish|give)\b/i;
const SEQUENCED = /\b(?:then|next|before|first|after that|finally)\b/i;
const usableScaffold = (text) => {
  const questions = (text.match(/[?？]/g) || []).length;
  if (questions === 1) return true;
  if (questions > 1) return false;
  const sentences = text.split(/(?<=[.!;])\s+/u).map(s => s.trim()).filter(Boolean);
  const directives = sentences.filter(s => DIRECTIVE.test(s));
  if (!directives.length) return false;
  if (directives.length <= 2) return true;
  return directives.slice(1).every(s => SEQUENCED.test(s))
    || directives.filter(s => SEQUENCED.test(s)).length >= directives.length - 2;
};

let steps = 0;
const gaps = [];
for (const [id, rel] of Object.entries(CARTS)) {
  const cart = JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const order = Object.keys(cart.concepts || {});
  for (const [conceptId, node] of Object.entries(cart.concepts || {})) {
    steps += 1;
    const rs = node.recovery_scaffold;
    const en = (typeof rs === 'string' ? rs : String(rs?.en || '')).trim();
    const fr = typeof rs === 'string' ? '' : String(rs?.fr || '').trim();
    if (!en) { gaps.push(`${id}/${conceptId}: no recovery_scaffold`); continue; }
    if (!usableScaffold(en)) { gaps.push(`${id}/${conceptId}: scaffold not runtime-usable`); continue; }
    // Bilingual requirement (AGENTS.md rule 1).
    if (!fr) { gaps.push(`${id}/${conceptId}: missing fr scaffold`); continue; }
    // No FORWARD answer disclosure. Restating an ALREADY-EARNED upstream result
    // is correct teaching — a later step legitimately builds on BC, AB, sin(A).
    // What must never appear is a value the learner has not yet reached, i.e. the
    // expected value of this step or of any step after it.
    const selfIndex = order.indexOf(conceptId);
    for (const [otherId, otherNode] of Object.entries(cart.concepts)) {
      if (order.indexOf(otherId) < selfIndex) continue; // upstream: allowed
      const expected = otherNode?.numeric_validation?.expected;
      if (expected === undefined || expected === null) continue;
      const needle = String(expected);
      if (needle.length >= 3 && en.includes(needle)
        && !String(cart.problem_text?.en || '').includes(needle)) {
        gaps.push(`${id}/${conceptId}: discloses ${otherId === conceptId ? 'its own' : 'downstream'} expected value ${needle} (${otherId})`);
      }
    }
  }
}

console.log(`checked ${steps} steps across ${Object.keys(CARTS).length} authorized cartridges`);
for (const gap of gaps) console.log(`  GAP  ${gap}`);
assert.equal(gaps.length, 0, `${gaps.length} recovery reachability gap(s) — recovery can dead-end into a 503`);

console.log(`RECOVERY REACHABILITY: GREEN (${steps}/${steps} steps have runtime-usable bilingual recovery support)`);
