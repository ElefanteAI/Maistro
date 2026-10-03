import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { boundSourceCheckCorrection } from '../../../../../../../../lib/tutor-claim-guard.js';
import { evaluateTutorReply } from '../../../../../../../../lib/tutor-math-guard.js';
import { validateBoundInquiryInterpretation } from '../../../../../../../../lib/interpretation-clarification.js';

const root = fileURLToPath(new URL('../../../../../../../../', import.meta.url));
const evidence = new URL('./', import.meta.url);
const reserved = JSON.parse(await readFile(new URL('./q2-check-truth-independent-reserved.json', import.meta.url)));
const original = JSON.parse(await readFile(root + 'data/cartridges/sec3/s3q02_polynomial_expansion.json'));
const hash = value => createHash('sha256').update(value).digest('hex');
const sources = {};
for (const file of ['lib/tutor-claim-guard.js', 'lib/tutor-math-guard.js', 'lib/session-orchestrator.js']) sources[file] = hash(await readFile(root + file));
const noResolution = new Set(['unsupported-tail', 'multiple-request-targets', 'reported-only', 'hypothetical-only', 'future-only',
  'uncertain-scope', 'stale-request-identity', 'whole-source-at-zero', 'authored-extension-unavailable']);
const records = [];
for (const c of reserved.cases) {
  if (['t2-already-delivered-t3-local-help', 'rejected-emission-no-support'].includes(c.id)) {
    records.push({ id: c.id, executed: false, reason: 'Full consumer/emitter case; not exercised by this production API matrix.' });
    continue;
  }
  const cart = structuredClone(original);
  if (c.given !== 'actual') {
    const given = reserved.givens[c.given];
    const variable = c.given === 'heldout' ? 'y' : 'z';
    const relation = { id: 'unseen_local', origin: c.origin_override || 'source_solution', input: given.before,
      output: given.after.split(' = ')[1], variables: [variable] };
    cart.problem_contract.mathematical_problem.relationships = [relation];
    cart.problem_contract.transformations.items = [{ id: 'unseen_transform', relationship_id: relation.id,
      origin: relation.origin, before: { en: given.before, fr: given.before }, after: { en: given.after, fr: given.after },
      justification: { en: 'Distribute each factor over every term.', fr: 'Distribue chaque facteur sur tous les termes.' },
      help: { en: 'Keep each sign attached to its term.', fr: 'Garde chaque signe avec son terme.' } }];
  }
  const message = c.message;
  const raw = JSON.stringify({ inquiry_scope: c.scope || 'current_own', learner_quote: c.message, reply: c.reply });
  const interpretation = validateBoundInquiryInterpretation(raw, { message, turn: 3, turnRequestId: 'independent-current', locale: 'en' });
  if (c.binding_override) Object.assign(interpretation.binding, { turn: c.binding_override.turn, turnRequestId: c.binding_override.requestId });
  const out = boundSourceCheckCorrection(cart, interpretation, { message, turn: 3, turnRequestId: 'independent-current', locale: 'en' });
  const selected = out ? out.correction : c.reply;
  const guard = evaluateTutorReply(selected, { cart, activeStepId: 'expands_second_square', session: { litCount: 0, totalConcepts: 5 },
    studentMessage: message, locale: 'en', requireActiveQuestion: false });
  let pass;
  if (noResolution.has(c.id)) pass = out === null;
  else pass = Boolean(out && guard.allow);
  if (c.id === 'whole-source-at-zero') pass = out === null;
  records.push({ id: c.id, executed: true, pass, scope: 'Production bound-source helper and final tutor math guard; not a full emitter run',
    resolution: out, selected, guard });
}
const extras = [
  { id: 'correct-request-false-prose-output', mutate: false, duplicate: false,
    expect: 'Eligible correct equality uses the same checked source output and removes contradictory draft prose.' },
  { id: 'transform-render-conflict', mutate: true, duplicate: false,
    expect: 'Incorrect authored after equality must not be selected.' },
  { id: 'duplicate-transform-authority', mutate: false, duplicate: true,
    expect: 'Duplicate source transformation authority abstains.' },
];
for (const c of extras) {
  const cart = structuredClone(original);
  if (c.mutate) cart.problem_contract.transformations.items.find(t => t.relationship_id === 'second_square').after.en = '(3x - 2)(3x - 2) = 9x^2 + 12x + 4';
  if (c.duplicate) cart.problem_contract.transformations.items.push({ ...cart.problem_contract.transformations.items.find(t => t.relationship_id === 'second_square'), id: 'unseen_duplicate' });
  const message = 'Can you check (3x - 2)(3x - 2) = 9x^2 - 12x + 4?';
  const interpretation = validateBoundInquiryInterpretation(JSON.stringify({ inquiry_scope: 'current_own', learner_quote: message, reply: 'Yes, the middle term is positive 12x.' }),
    { message, turn: 3, turnRequestId: 'independent-current' });
  const out = boundSourceCheckCorrection(cart, interpretation, { message, turn: 3, turnRequestId: 'independent-current' });
  const selected = out ? out.correction : 'Yes, the middle term is positive 12x.';
  const guard = evaluateTutorReply(selected, { cart, activeStepId: 'expands_second_square', session: { litCount: 0, totalConcepts: 5 }, studentMessage: message });
  records.push({ id: c.id, executed: true, pass: c.id === 'correct-request-false-prose-output' ? Boolean(out && guard.allow && !/positive 12x/i.test(selected)) : out === null,
    expect: c.expect, resolution: out, selected, guard });
}
const result = { schema: 'maestro.q2-check-truth-attempt2-owner-controls.v1', sources,
  reserved_sha256: hash(await readFile(new URL('./q2-check-truth-independent-reserved.json', import.meta.url))), records,
  counts: { executed: records.filter(r => r.executed).length, passed: records.filter(r => r.executed && r.pass).length,
    failed: records.filter(r => r.executed && !r.pass).length, unrun: records.filter(r => !r.executed).length },
  mock_provider_calls: 0, real_provider_calls: 0, external_calls: 0, cost_usd: 0 };
await writeFile(new URL('./q2-tutor-check-truth-attempt2-api-controls-rerun1-result.json', evidence), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ sources, counts: result.counts, failures: records.filter(r => r.executed && !r.pass) }, null, 2));
