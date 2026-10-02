import fs from 'node:fs';
import crypto from 'node:crypto';
import { buildAuthoredTeachingCatalog, selectAuthoredTeachingCandidate } from '../../../../../../../../lib/authored-teaching-selection.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';

const root = process.cwd();
const evidence = `${root}/data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7`;
const lesson = JSON.parse(fs.readFileSync(`${evidence}/q2-structured-normal-current-lesson.json`, 'utf8'));
const cart = compileCartridge(JSON.parse(fs.readFileSync(`${root}/data/cartridges/sec3/s3q02_polynomial_expansion.json`, 'utf8')));
const expected = [
  { turn: 1, id: 'problem_contract.transformations.multiply_trinomials', includes: 'Each of the three terms' },
  { turn: 2, id: 'conversation_anchors.clarification_responses.support_03', includes: 'one numerical value cannot prove' },
  { turn: 3, id: 'conversation_anchors.clarification_responses.support_02', includes: 'booklet shows the repeated-product meaning' },
  { turn: 4, id: 'problem_contract.transformations.full_source', includes: '44x' },
];
const cases = [];
const history = [];
const events = [];

for (const item of expected) {
  const turn = lesson.turns[item.turn - 1];
  const message = turn.submitted_message;
  const session = { history, analytics: { events }, conceptStates: turn.state_after.concept_states };
  const assessment = assessSolutionRouteTurn(cart, message, history, 'en', item.turn);
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: turn.active_step_id,
    studentMessage: message, locale: 'en', focusConcern: true, mathAssessment: assessment });
  const candidate = catalog.find(entry => entry.id === item.id);
  if (!candidate || !candidate.text.toLowerCase().includes(item.includes.toLowerCase())) {
    throw new Error(`missing/mismatched authored source for turn ${item.turn}`);
  }
  const fullSource = catalog.find(entry => entry.id === 'problem_contract.transformations.full_source');
  if (item.turn === 1 && fullSource?.text.includes('144x⁴ − 264x³')) {
    throw new Error('complete result was disclosed before the graph recorded the source-result step');
  }
  const delivery = selectAuthoredTeachingCandidate({ output: JSON.stringify({ selection_id: item.id }),
    catalog, cart, activeStepId: turn.active_step_id, session, studentMessage: message, locale: 'en' });
  if (!delivery.allowed || delivery.text !== candidate.text) throw new Error(`guard rejected/changed turn ${item.turn}`);
  if (item.turn === 4 && assessment.observed_errors.length !== 0) {
    throw new Error('uncertain/retracted T4 work was converted into an observed error');
  }
  cases.push({ turn: item.turn, selected_source_id: candidate.id, concept_id: candidate.conceptId,
    text_sha256: crypto.createHash('sha256').update(delivery.text).digest('hex'),
    guard_allowed: delivery.allowed, observed_errors: assessment.observed_errors.length,
    source_step_lit_before_delivery: candidate.conceptId
      ? session.conceptStates?.[candidate.conceptId] === 'LIT' : null,
    repeated_source_ids: events.filter(event => event.type === 'teaching_support').map(event => event.authored_source_id) });
  history.push({ role: 'user', content: message }, { role: 'assistant', content: delivery.text });
  events.push({ type: 'teaching_support', turn: item.turn, authored_source_id: candidate.id,
    source_id: candidate.id, concept_id: candidate.conceptId });
}

for (const [name, text] of [
  ['unknown_hypothetical', 'I wonder whether mystery(x) changes the result; I am not claiming it does.'],
  ['quoted', 'Another person wrote “144x^4-264x^3+169x^2+44x+4”; I am asking whether that quote is correct.'],
  ['planned', 'I plan to compare the two routes next; I have not done that calculation yet.'],
  ['valid_alternative', lesson.turns[2].submitted_message],
]) {
  const assessment = assessSolutionRouteTurn(cart, text, [], 'en', 20);
  if (assessment.observed_errors.length) throw new Error(`${name} control created an observed error`);
  cases.push({ control: name, observed_errors: assessment.observed_errors.length,
    claim_statuses: assessment.claims.map(claim => claim.assessment) });
}

const result = { schema: 'q2-authored-delivery-attempt2-check.v1', provider_calls: 0,
  method: 'retained Student inputs with sequential selected source texts/events; no model selection simulated as live', cases };
fs.writeFileSync(`${evidence}/q2-authored-delivery-attempt2-result.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
