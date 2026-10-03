import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { compileCartridge } from '../../../../../../../../lib/cartridge-compiler.js';
import { buildTutorDebrief } from '../../../../../../../../lib/session-analytics.js';
import { pick } from '../../../../../../../../lib/i18n.js';

const root = process.cwd();
const evidence = fileURLToPath(new URL('./', import.meta.url));
const outPath = join(evidence, 'q2-reporting-event-role-final-step3-analytics-projection-result.json');
const sourcePath = join(evidence, 'q2-instructional-continuity-owner-seven-turn-http-result.json');
const retained = JSON.parse(await readFile(sourcePath, 'utf8'));
const cart = compileCartridge(JSON.parse(await readFile(join(root, 'data/cartridges/sec3/s3q02_polynomial_expansion.json'), 'utf8')), { source: 's3q02' });
const base = retained.private_snapshot;
const clone = value => structuredClone(value);
const makeSession = ({ threads = base.resume_state.questionThreads, events = base.events } = {}) => ({
  history: clone(base.resume_state.history), questionThreads: clone(threads),
  analytics: { events: clone(events), turns: 7 }, conceptStates: clone(base.concept_states),
  openConcernPending: base.open_concern_pending, solutionCompletionProvenance: clone(base.solution_completion_provenance || null),
});
const before = retained.tutor_export.analytics.tutor_debrief;
const session = makeSession();
const threadBefore = clone(session.questionThreads);
const result = buildTutorDebrief(session, cart, 'en');
const first = result.graph_progress.find(item => item.concept_id === 'expands_first_square');
console.log(JSON.stringify({ first, delivery: base.resume_state.questionThreads.threads[0].deliveries[0],
  catalog: cart.student_copy_catalog.find(item => item.id === base.resume_state.questionThreads.threads[0].deliveries[0].authored_source_id),
  lit: base.concept_states, events: base.events.filter(e => e.turn <= 2) }, null, 2));
assert.equal(before.graph_progress.find(item => item.concept_id === 'expands_first_square').support_status,
  'progress_without_prior_logged_support');

const withDeliveryTurn = value => {
  const copy = clone(value);
  copy.threads[0].deliveries[0].turn = 2;
  return copy;
};
const sameTurn = buildTutorDebrief(makeSession({ threads: withDeliveryTurn(base.resume_state.questionThreads) }), cart, 'en')
  .graph_progress.find(item => item.concept_id === 'expands_first_square');
const laterThreads = withDeliveryTurn(base.resume_state.questionThreads);
laterThreads.threads[0].deliveries[0].turn = 3;
const later = buildTutorDebrief(makeSession({ threads: laterThreads }), cart, 'en')
  .graph_progress.find(item => item.concept_id === 'expands_first_square');
const missingSourceThreads = clone(base.resume_state.questionThreads);
delete missingSourceThreads.threads[0].deliveries[0].authored_source_id;
const missingSource = buildTutorDebrief(makeSession({ threads: missingSourceThreads }), cart, 'en')
  .graph_progress.find(item => item.concept_id === 'expands_first_square');
const badHashThreads = clone(base.resume_state.questionThreads);
badHashThreads.threads[0].deliveries[0].content_sha256 = '0'.repeat(64);
const badHash = buildTutorDebrief(makeSession({ threads: badHashThreads }), cart, 'en')
  .graph_progress.find(item => item.concept_id === 'expands_first_square');
const ambiguousCart = clone(cart);
ambiguousCart.student_copy_catalog.find(item => item.id === 'problem_contract.transformations.items.full_source.teaching_support').concept_id = null;
ambiguousCart.problem_contract.learning_objectives.observations.push({ ...clone(ambiguousCart.problem_contract.learning_objectives.observations.find(item => item.transformation_id === 'full_source')) });
const ambiguous = buildTutorDebrief(makeSession(), ambiguousCart, 'en');
const legacy = makeSession({ threads: null });
const legacyResult = buildTutorDebrief(legacy, cart, 'en').graph_progress.find(item => item.concept_id === 'expands_first_square');
const frenchThreads = clone(base.resume_state.questionThreads);
const frenchDelivery = frenchThreads.threads[0].deliveries[0];
const frenchEntry = cart.student_copy_catalog.find(item => item.id === frenchDelivery.authored_source_id);
frenchDelivery.final_text = pick(frenchEntry.text, 'fr').value;
frenchDelivery.content_sha256 = createHash('sha256').update(frenchDelivery.final_text).digest('hex');
const french = buildTutorDebrief(makeSession({ threads: frenchThreads }), cart, 'fr')
  .graph_progress.find(item => item.concept_id === 'expands_first_square');
const formulaEntry = cart.student_copy_catalog.find(item => item.role === 'formula_explanation'
  && item.concept_id === 'expands_first_square');
let formulaRoleMaps = false;
if (formulaEntry) {
  const formulaThreads = clone(base.resume_state.questionThreads);
  const formulaDelivery = formulaThreads.threads[0].deliveries[0];
  formulaDelivery.authored_source_id = formulaEntry.id;
  formulaDelivery.final_text = pick(formulaEntry.text, 'en').value;
  formulaDelivery.content_sha256 = createHash('sha256').update(formulaDelivery.final_text).digest('hex');
  formulaRoleMaps = buildTutorDebrief(makeSession({ threads: formulaThreads }), cart, 'en')
    .graph_progress.find(item => item.concept_id === 'expands_first_square')?.support_status === 'progress_after_logged_support';
}
const checks = {
  t1_exact_canonical_delivery_maps_to_declared_concept: first?.support_status === 'progress_after_logged_support',
  graph_evidence_identity_unchanged: result.graph_progress.find(item => item.concept_id === 'expands_first_square')?.source_turn === 2,
  canonical_thread_identity_preserved: JSON.stringify(session.questionThreads) === JSON.stringify(threadBefore),
  no_independent_mastery_inferred: result.demonstrated?.length === 0,
  same_turn_help_not_prior: sameTurn?.support_status === 'progress_without_prior_logged_support',
  later_help_not_prior: later?.support_status === 'progress_without_prior_logged_support',
  missing_source_unknown: missingSource?.support_status === 'progress_without_prior_logged_support',
  bad_content_hash_unknown: badHash?.support_status === 'progress_without_prior_logged_support',
  ambiguous_transformation_binding_unknown: !ambiguous.support.some(item => item.source_id === 'completion.concern.authored_selection'
    && item.turn === 6 && item.concept_id === 'collects_like_terms'),
  legacy_concern_delivery_unbound: legacyResult?.support_status === 'progress_without_prior_logged_support',
  french_projection_same_status: french?.support_status === 'progress_after_logged_support',
  compiler_formula_explanation_role_maps: formulaRoleMaps,
};
for (const [name, ok] of Object.entries(checks)) assert.ok(ok, name);
const hash = async path => createHash('sha256').update(await readFile(path)).digest('hex');
const output = { schema: 'maestro.q2-evaluator-feedback-step3-analytics-projection.v1', status: 'PASS',
  baseline: { result: 'q2-instructional-continuity-owner-seven-turn-http-result.json',
    t2_support_status: 'progress_without_prior_logged_support', completion_turn: retained.tutor_export.analytics.solution?.completion_turn ?? null },
  changed: { t2_support_status: first.support_status, completion_turn: result.solution_completion?.completion_turn ?? null },
  checks, catalog_role_controls: { formula_entry: formulaEntry?.id ?? null,
    misconception_entries_available: cart.student_copy_catalog.some(item => item.role === 'misconception_support') },
  source_hashes: { analytics: await hash(join(root, 'lib/session-analytics.js')),
    selector: await hash(join(root, 'lib/authored-teaching-selection.js')),
    orchestrator: await hash(join(root, 'lib/session-orchestrator.js')) },
  resources: { provider_calls: 0, actual_model_calls: 0, external_calls: 0, cost_usd: 0 } };
await writeFile(outPath, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ status: output.status, outPath, checks, source_hashes: output.source_hashes }, null, 2));

