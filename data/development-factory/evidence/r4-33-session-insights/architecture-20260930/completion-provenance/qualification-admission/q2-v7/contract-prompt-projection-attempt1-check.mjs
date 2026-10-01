import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import cart from '../../../../../../../../data/cartridges/sec3/s3q02_polynomial_expansion.json' with { type: 'json' };
import { buildTutorPrompt as buildCurrent } from '../../../../../../../../lib/tutor-prompt.js';
import { assessSolutionRouteTurn } from '../../../../../../../../lib/solution-completion.js';
import { buildAuthoredTeachingCatalog } from '../../../../../../../../lib/authored-teaching-selection.js';
const baselineText = execFileSync('git', ['show', 'HEAD:lib/tutor-prompt.js'], { encoding: 'utf8' })
  .replace(/from\s+(['"])(\.\/[^'"]+)\1/g, (_, quote, specifier) => `from '${pathToFileURL(resolve('lib', specifier)).href}'`);
const buildBaseline = (await import(`data:text/javascript;base64,${Buffer.from(baselineText).toString('base64')}`)).buildTutorPrompt;
const actual = `I expanded both factors using (a − b)² = a² − 2ab + b² first:\n(4x − 1)² = 16x² − 8x + 1\n(3x − 2)² = 9x² − 12x + 4\nThen I multiplied those two trinomials term-by-term. Why would the tutor want me to combine them as [(4x − 1)(3x − 2)]² and expand first? Isn’t my way valid too?`;
const cases = [
  { name: 'actual_retained', message: actual },
  { name: 'changed_givens_notation', message: 'I wrote (4x−1)² = 16x² − 8x + 2. Is that the same square?' },
  { name: 'alternative_with_intermediate', message: 'I expanded each square separately, then multiplied the two trinomials. Is this valid?' },
  { name: 'quoted_or_planned', message: 'I have not used the product-first route. If I tried “[(4x−1)(3x−2)]²”, would it be valid?' },
  { name: 'contradiction_unequal_exponent', message: 'I claim (4x−1)² = 16x³ − 8x + 1. Is my equation correct?' },
  { name: 'unsupported_syntax', message: 'Would sqrt((4x−1)^2)?? prove the same result?' },
];
const session = { conceptStates: { expands_first_square: 'LIT', expands_second_square: 'BLOCKED', collects_like_terms: 'BLOCKED', identifies_answer: 'UNLIT', multiplies_binomials: 'BLOCKED' }, litCount: 1, totalConcepts: 5, history: [], analytics: { events: [{ type: 'concept_lit', concept_id: 'expands_first_square' }] } };
const stable = (value) => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
function compact(a) {
  const claims = a?.claims;
  if (!Array.isArray(claims) || claims.length < 2) return a;
  const sharedKeys = Object.keys(claims[0]).filter(key => claims.every(c => Object.hasOwn(c, key) && JSON.stringify(c[key]) === JSON.stringify(claims[0][key])));
  if (!sharedKeys.length) return a;
  return { ...a, shared_claim_fields: Object.fromEntries(sharedKeys.map(k => [k, claims[0][k]])), claims: claims.map(c => Object.fromEntries(Object.entries(c).filter(([k]) => !sharedKeys.includes(k)))) };
}
function render(message, openConcern = true) {
  const assessment = assessSolutionRouteTurn(cart, message, [], 'en', 1);
  const catalog = buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'expands_second_square', studentMessage: message, locale: 'en', focusConcern: true, mathAssessment: assessment });
  const options = { latestMessage: message, studentMove: { class: 'productive' }, openConcern, mathAssessment: openConcern ? assessment : null, openConcernSourceOptions: openConcern ? catalog.slice(0, 3).map(x => ({ id: x.id, text: x.text })) : [], graphAdvanced: true, litDelta: 1 };
  const prompt = buildCurrent(cart, session, 'en', 'expands_second_square', options);
  const encoded = JSON.stringify(compact(assessment));
  const roundTrip = compact(assessment).claims.map(c => ({ ...compact(assessment).shared_claim_fields, ...c }));
  return { assessment, prompt, assessmentEmbedded: prompt.includes(encoded), assessmentRoundTrip: JSON.stringify(stable(roundTrip)) === JSON.stringify(stable(assessment.claims)) };
}
const actualResult = render(actual, true);
const oldPrompt = buildBaseline(cart, session, 'en', 'expands_second_square', { latestMessage: actual, studentMove: { class: 'productive' }, openConcern: true, mathAssessment: actualResult.assessment, openConcernSourceOptions: buildAuthoredTeachingCatalog({ cart, session, activeStepId: 'expands_second_square', studentMessage: actual, locale: 'en', focusConcern: true, mathAssessment: actualResult.assessment }).slice(0, 3).map(x => ({ id: x.id, text: x.text })), graphAdvanced: true, litDelta: 1 });
const contractRows = [];
for (const item of cart.problem_contract.learner_questions.items) contractRows.push([item.question.en, item.context.en, item.source_fact.en].filter(Boolean).join('\n'));
for (const item of cart.problem_contract.transformations.items) contractRows.push([[item.before.en && item.after.en ? `${item.before.en} → ${item.after.en}` : '', item.justification.en, item.help.en].filter(Boolean).join('\n')]);
const contractIndexes = contractRows.map(row => actualResult.prompt.indexOf(Array.isArray(row) ? row[0] : row));
const actualCoverage = actualResult.assessmentEmbedded && actualResult.assessmentRoundTrip && contractIndexes.every((index, i) => index >= 0 && (i === 0 || index > contractIndexes[i - 1]));
const transfer = cases.map(test => {
  const result = render(test.message, true);
  return { name: test.name, claims: result.assessment.claims.length, statuses: [...new Set(result.assessment.claims.map(c => c.assessment))], provenances: [...new Set(result.assessment.claims.map(c => c.provenance))], embedded: result.assessmentEmbedded, roundTrip: result.assessmentRoundTrip };
});
const legacyOptions = { latestMessage: actual, studentMove: { class: 'productive' }, openConcern: false, mathAssessment: null, openConcernSourceOptions: [], graphAdvanced: true, litDelta: 1 };
const legacyBaseline = buildBaseline(cart, session, 'en', 'expands_second_square', legacyOptions);
const legacyCurrent = buildCurrent(cart, session, 'en', 'expands_second_square', legacyOptions);
const result = { actual_retained: { old_chars: oldPrompt.length, new_chars: actualResult.prompt.length, chars_reduced: oldPrompt.length - actualResult.prompt.length, old_utf8_bytes: Buffer.byteLength(oldPrompt), new_utf8_bytes: Buffer.byteLength(actualResult.prompt), old_prompt_tokens_from_actual_replay: 4069, new_gemma_token_count: null, token_note: 'No new Gemma token estimate was generated; only the next fixed-setting live replay can measure new prompt tokens.' }, actual_coverage: { all_three_questions_and_all_six_transformations_verbatim_in_order: actualCoverage, each_contract_row_index: contractIndexes, assessment_embedded_and_losslessly_reconstructed: actualResult.assessmentEmbedded && actualResult.assessmentRoundTrip, current_claim_statuses: [...new Set(actualResult.assessment.claims.map(c => c.assessment))], current_observed_errors: actualResult.assessment.observed_errors }, transfer, legacy_noncontract_prompt_byte_identical: legacyBaseline === legacyCurrent, source_sha256: createHash('sha256').update(readFileSync('lib/tutor-prompt.js')).digest('hex') };
console.log(JSON.stringify(result, null, 2));
