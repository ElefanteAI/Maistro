import fs from 'node:fs';
import { buildAuthoredTeachingCatalog, selectAuthoredTeachingCandidate } from '../../../../../../../../lib/authored-teaching-selection.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';

const root = process.cwd();
const evidence = `${root}/data/development-factory/evidence/r4-33-session-insights/architecture-20260930/completion-provenance/qualification-admission/q2-v7`;
const lesson = JSON.parse(fs.readFileSync(`${evidence}/q2-structured-normal-current-lesson.json`, 'utf8'));
const cart = compileCartridge(JSON.parse(fs.readFileSync(`${root}/data/cartridges/sec3/s3q02_polynomial_expansion.json`, 'utf8')));
const expected = [
  { turn: 1, id: 'solution_path_bindings.collects_like_terms', includes: '144x⁴ − 192x³' },
  { turn: 2, id: 'conversation_anchors.clarification_responses.support_03', includes: 'one numerical value cannot prove' },
  { turn: 3, id: 'conversation_anchors.clarification_responses.support_02', includes: 'The booklet shows the repeated-product meaning' },
  { turn: 4, id: 'solution_path_bindings.collects_like_terms', includes: '44x + 4' },
];
const cases = [];

for (const item of expected) {
  const turn = lesson.turns[item.turn - 1];
  const history = lesson.turns.slice(0, item.turn - 1).flatMap(previous => [
    { role: 'user', content: previous.submitted_message },
    { role: 'assistant', content: previous.tutor_response?.response || previous.tutor_response?.text || '' },
  ]);
  const session = { history, analytics: { events: [] } };
  const assessment = assessSolutionRouteTurn(cart, turn.submitted_message, history, 'en', item.turn);
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: turn.active_step_id,
    studentMessage: turn.submitted_message, locale: 'en', focusConcern: true, mathAssessment: assessment });
  const candidate = catalog.find(entry => entry.id === item.id);
  if (!candidate || !candidate.text.toLowerCase().includes(item.includes.toLowerCase())) {
    throw new Error(`missing or mismatched expected authored candidate for turn ${item.turn}`);
  }
  const delivery = selectAuthoredTeachingCandidate({ output: JSON.stringify({ selection_id: item.id }),
    catalog, cart, session, activeStepId: turn.active_step_id, studentMessage: turn.submitted_message, locale: 'en' });
  if (!delivery.allowed || delivery.text !== candidate.text) {
    throw new Error(`existing delivery guard rejected or changed turn ${item.turn} source text`);
  }
  cases.push({ turn: item.turn, source_id: candidate.id, kind: candidate.kind,
    delivered_text_sha256: (await import('node:crypto')).createHash('sha256').update(delivery.text).digest('hex'),
    existing_guard_allowed: delivery.allowed, observed_errors: assessment.observed_errors.length });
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
    claims: assessment.claims.map(claim => ({ assessment: claim.assessment, ownership: claim.ownership,
      provenance: claim.provenance })) });
}

const result = { schema: 'q2-authored-delivery-attempt1-check.v1', provider_calls: 0,
  retained_lesson: lesson.output_file, cases };
fs.writeFileSync(`${evidence}/q2-authored-delivery-attempt1-result.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
