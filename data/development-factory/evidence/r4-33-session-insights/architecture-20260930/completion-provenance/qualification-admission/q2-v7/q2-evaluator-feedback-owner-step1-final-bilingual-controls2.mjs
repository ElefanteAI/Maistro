import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { sourceGroundedConcernCandidate, createStudentDeliveryReceipt, verifyStudentDeliveryReceipt } from '../../../../../../../../lib/authored-teaching-selection.js';

const root = process.cwd();
const evidence = fileURLToPath(new URL('./', import.meta.url));
const output = join(evidence, 'q2-evaluator-feedback-owner-step1-final-bilingual-controls2-result.json');
const raw = JSON.parse(await readFile(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8'));
const cart = compileCartridge(raw, { source: 's3q02' });
const message = 'That answers my question. (16x² − 8x + 1)(9x² − 12x + 4) = 144x⁴ − 264x³ + 169x² − 44x + 5.';
const turn = 6;
const locale = 'en';
const history = [{ role: 'assistant', content: 'Earlier support was delivered.' }];
const assessment = assessSolutionRouteTurn(cart, message, history, locale, turn);
const claim = assessment.claims.find(item => assessment.observed_errors.includes(item.id));
assert.ok(claim, 'current supported adopted contradiction must be independently assessed');
const session = { history: [...history], analytics: { turns: turn - 1, events: [] } };
const candidate = sourceGroundedConcernCandidate({ cart, session, activeStepId: null,
  studentMessage: message, locale, mathAssessment: assessment });
assert.equal(candidate?.kind, 'observed_math_error_correction');
const assessmentFr = assessSolutionRouteTurn(cart, message, history, 'fr', turn);
const candidateFr = sourceGroundedConcernCandidate({ cart, session, activeStepId: null,
  studentMessage: message, locale: 'fr', mathAssessment: assessmentFr });
assert.ok(candidateFr?.text.startsWith('Pour x = 0,'));
const requestId = 'step1-receipt-control-request';
const receipt = createStudentDeliveryReceipt({ cart, evaluatorCorrectionClaimId: claim.id,
  text: candidate.text, locale, session, message, requestId, turn });
assert.ok(receipt);
const receiptFr = createStudentDeliveryReceipt({ cart, evaluatorCorrectionClaimId: claim.id,
  text: candidateFr.text, locale: 'fr', session, message, requestId, turn });
assert.ok(receiptFr);
const validPrecommit = verifyStudentDeliveryReceipt(receipt, { cart, session, message, requestId, turn, text: candidate.text });
const validPrecommitFr = verifyStudentDeliveryReceipt(receiptFr, { cart, session, message, requestId, turn, text: candidateFr.text });
const forged = createStudentDeliveryReceipt({ cart, evaluatorCorrectionClaimId: 'forged-claim',
  text: candidate.text, locale, session, message, requestId, turn });
const staleRequest = verifyStudentDeliveryReceipt(receipt, { cart, session, message, requestId: 'stale', turn, text: candidate.text });
const staleMessage = verifyStudentDeliveryReceipt(receipt, { cart, session, message: `${message} `, requestId, turn, text: candidate.text });
const changedBody = verifyStudentDeliveryReceipt(receipt, { cart, session, message, requestId, turn, text: `${candidate.text} ` });
const extraPrecommitContext = { ...session, history: [...session.history, { role: 'assistant', content: 'extra context' }] };
const extraPrecommitRejected = !verifyStudentDeliveryReceipt(receipt, { cart, session: extraPrecommitContext,
  message, requestId, turn, text: candidate.text });
session.analytics.turns = turn;
session.history.push({ role: 'user', content: message }, { role: 'assistant', content: candidate.text });
const validPublished = verifyStudentDeliveryReceipt(receipt, { cart, session, message, requestId, turn, text: candidate.text, phase: 'published' });
const insertedPublishedContext = { ...session, history: [...history, { role: 'assistant', content: 'inserted context' },
  { role: 'user', content: message }, { role: 'assistant', content: candidate.text }] };
const insertedPublishedRejected = !verifyStudentDeliveryReceipt(receipt, { cart, session: insertedPublishedContext,
  message, requestId, turn, text: candidate.text, phase: 'published' });
const alteredHistory = { ...session, history: session.history.map((item, i) => i === 0 ? { ...item, content: 'changed prior history' } : item) };
const changedHistory = verifyStudentDeliveryReceipt(receipt, { cart, session: alteredHistory, message, requestId, turn, text: candidate.text, phase: 'published' });
const changedSource = structuredClone(cart);
changedSource.solution_routes.find(item => item.id === claim.declaration_id).source_expression += ' + 1';
const sourceChanged = verifyStudentDeliveryReceipt(receipt, { cart: changedSource, session, message, requestId, turn, text: candidate.text, phase: 'published' });
const tutorSupplied = assessSolutionRouteTurn(cart, message, [{ role: 'assistant', content: message }], locale, turn);
const unsupported = assessSolutionRouteTurn(cart, 'Maybe the product equals 144x⁴ − 264x³ + 169x² − 44x + 5?', [], locale, turn);
const checks = { observed_adopted_contradiction: true, guarded_candidate: candidate.kind === 'observed_math_error_correction',
  bilingual_pair_rendered: validPrecommitFr,
  current_precommit_receipt: validPrecommit, current_published_receipt: validPublished,
  forged_claim_rejected: forged === null, stale_request_rejected: !staleRequest,
  changed_message_rejected: !staleMessage, changed_render_rejected: !changedBody,
  extra_precommit_context_rejected: extraPrecommitRejected,
  inserted_published_context_rejected: insertedPublishedRejected,
  changed_prehistory_rejected: !changedHistory, changed_source_rejected: !sourceChanged,
  tutor_supplied_not_observed: tutorSupplied.observed_errors.length === 0,
  unsupported_not_observed: unsupported.observed_errors.length === 0 };
for (const [name, ok] of Object.entries(checks)) assert.ok(ok, name);
const fileHash = async path => createHash('sha256').update(await readFile(path)).digest('hex');
const result = { schema: 'maestro.q2-evaluator-feedback-step1-controls.v1', status: 'PASS', claim_id: claim.id,
  correction: candidate.text, proof: receipt.evaluator_correction, checks,
  source_hashes: { selector: await fileHash(join(root, 'lib/authored-teaching-selection.js')),
    orchestrator: await fileHash(join(root, 'lib/session-orchestrator.js')),
    analytics: await fileHash(join(root, 'lib/session-analytics.js')) },
  resources: { actual_model_calls: 0, external_calls: 0, provider_calls: 0, cost_usd: 0 } };
await writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ status: result.status, output, checks }, null, 2));

