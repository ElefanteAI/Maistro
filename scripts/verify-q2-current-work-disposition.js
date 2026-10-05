import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCartridge } from '../lib/cartridge-compiler.js';
import { assessSolutionRouteTurn } from '../lib/solution-completion.js';
import { buildSessionInsightSnapshot } from '../lib/session-analytics.js';
import {
  buildAuthoredTeachingCatalog,
  createStudentDeliveryReceipt,
  currentWorkDisposition,
  exactUnknownWorkClarification,
  selectCurrentWorkSource,
  verifyStudentDeliveryReceipt,
} from '../lib/authored-teaching-selection.js';

const cart = compileCartridge(JSON.parse(readFileSync(
  new URL('../data/cartridges/sec3/s3q02_polynomial_expansion.json', import.meta.url), 'utf8')));
const priorHelp = 'Squaring means multiplying the whole bracket by itself: (4x − 1)² = (4x − 1)(4x − 1). Distribution gives 16x² − 4x − 4x + 1 = 16x² − 8x + 1. The two cross-products explain the middle term.';
const session = {
  history: [{ role: 'assistant', content: priorHelp }],
  analytics: { turns: 1, events: [{ type: 'teaching_support',
    source_id: 'concepts.expands_first_square.formula_explanation' }] },
};
const assess = message => assessSolutionRouteTurn(cart, message, session.history, 'en', 2);

const unknownMessage = '16x2';
const unknown = currentWorkDisposition(cart, unknownMessage, assess(unknownMessage));
assert.equal(unknown.kind, 'unknown_exact_span');
const clarification = exactUnknownWorkClarification(unknownMessage, unknown.claim, 'en');
assert.match(clarification, /16x2/u);
assert.equal(exactUnknownWorkClarification(unknownMessage, { ...unknown.claim,
  raw_start: 1 }, 'en'), null);
const unknownReceipt = createStudentDeliveryReceipt({ cart, session,
  unknownWorkClaimId: unknown.claim.id, message: unknownMessage, text: clarification,
  locale: 'en', requestId: 'unknown', turn: 2 });
assert.ok(unknownReceipt);
assert.equal(verifyStudentDeliveryReceipt(unknownReceipt, { cart, session,
  message: unknownMessage, text: clarification, requestId: 'unknown', turn: 2 }), true);
assert.equal(verifyStudentDeliveryReceipt(unknownReceipt, { cart, session,
  message: unknownMessage, text: `${clarification}!`, requestId: 'unknown', turn: 2 }), false);
const publishedSession = { history: session.history.slice(), analytics: { turns: 1 } };
const publishedReceipt = createStudentDeliveryReceipt({ cart, session: publishedSession,
  unknownWorkClaimId: unknown.claim.id, message: unknownMessage, text: clarification,
  locale: 'en', requestId: 'published', turn: 2 });
publishedSession.history.push({ role: 'user', content: unknownMessage },
  { role: 'assistant', content: clarification });
publishedSession.analytics.turns = 2;
assert.equal(verifyStudentDeliveryReceipt(publishedReceipt, { cart, session: publishedSession,
  message: unknownMessage, text: clarification, requestId: 'published', turn: 2,
  phase: 'published' }), true);

const copiedMessage = '(4x - 1)(4x - 1) = 16x^2 - 8x + 1';
const copied = currentWorkDisposition(cart, copiedMessage, assess(copiedMessage));
assert.equal(copied.kind, 'supported_source_claim');
assert.equal(copied.claim.provenance, 'tutor_supplied');
assert.equal(copied.conceptId, 'expands_first_square');
const source = selectCurrentWorkSource({ cart, session, message: copiedMessage,
  locale: 'en', disposition: copied });
assert.equal(source?.id, 'problem_contract.transformations.items.first_square.teaching_support');
const sourceReceipt = createStudentDeliveryReceipt({ cart, session, sourceId: source.id,
  message: copiedMessage, text: source.text, locale: 'en', requestId: 'copied', turn: 2 });
assert.ok(sourceReceipt);
assert.equal(verifyStudentDeliveryReceipt(sourceReceipt, { cart, session,
  message: copiedMessage, text: source.text, requestId: 'copied', turn: 2 }), true);

const renewed = buildAuthoredTeachingCatalog({ cart, session,
  studentMessage: 'Please explain the first square again. I need more help.',
  activeStepId: 'expands_first_square', locale: 'en', focusConcern: true,
  declarationOwnedScope: true, maxCandidates: 48 });
assert.equal(renewed.some(item => item.id === 'concepts.expands_first_square.formula_explanation'), false);
assert.equal(renewed.some(item => item.id === source.id), true);

const exportSession = { ...session, conceptStates: Object.fromEntries(cart.concept_order
  .map(id => [id, 'BLOCKED'])), litCount: 0, totalConcepts: cart.concept_order.length,
  analytics: { turns: 2, events: [{ turn: 2, type: 'student_work_disposition',
    disposition: 'supported_source_claim', source_owner: copied.conceptId,
    claim_id: copied.claim.id, source_id: copied.claim.source_id,
    assessment: copied.claim.assessment, provenance: copied.claim.provenance,
    syntax: copied.claim.syntax, private_history: 'DO_NOT_EXPORT' }] } };
const exported = buildSessionInsightSnapshot(exportSession, { sessionId: 'q2-check',
  cartridgeId: cart.question_id, cart, locale: 'en' });
assert.equal(exported.events[0].source_owner, 'expands_first_square');
assert.equal(exported.events[0].provenance, 'tutor_supplied');
assert.equal(Object.hasOwn(exported.events[0], 'private_history'), false);

const independentOperation = '4x*4x - 4x - 4x + 1 = 16x^2 - 8x + 1';
const independent = currentWorkDisposition(cart, independentOperation, assess(independentOperation));
assert.equal(independent.kind, 'supported_source_claim');
assert.equal(independent.conceptId, 'expands_first_square');

process.stdout.write('PASS Q2 current work disposition and exact delivery receipts\n');
