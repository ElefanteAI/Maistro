import assert from 'node:assert/strict';
import fs from 'node:fs';

import { reconcileEvidenceLedger } from '../lib/evidence-ledger.js';
import { buildTutorGuardRepairPrompt, buildTutorPrompt } from '../lib/tutor-prompt.js';
import { buildTutorBrief, formatTutorBriefForPrompt } from '../lib/tutor-brief.js';

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, 'utf8'));
}

function cartridgeFiles() {
  const roots = ['data/cartridges/sec3', 'data/cartridges/sec4'];
  return roots.flatMap((root) => fs.readdirSync(root)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => `${root}/${name}`));
}

function makeSession(cart, activeId, litIds = []) {
  const conceptStates = {};
  for (const id of cart.concept_order || Object.keys(cart.concepts || {})) {
    conceptStates[id] = 'UNLIT';
  }
  for (const id of litIds) conceptStates[id] = 'LIT';
  if (activeId) conceptStates[activeId] = 'BLOCKED';
  return {
    conceptStates,
    litCount: Object.values(conceptStates).filter((state) => state === 'LIT').length,
    totalConcepts: Object.keys(conceptStates).length,
    history: [],
  };
}

function assertBriefContract(cart, brief, context) {
  assert.ok(brief.question_id, `${context}: missing question_id`);
  assert.ok(brief.question_type, `${context}: missing question_type`);
  assert.ok(brief.active_step_id, `${context}: missing active_step_id`);
  assert.ok(brief.active_step_label, `${context}: missing active_step_label`);
  assert.ok(brief.active_step_description, `${context}: missing active_step_description`);
  assert.ok(brief.problem_text, `${context}: missing problem_text`);
  assert.ok(brief.next_operation, `${context}: missing next_operation`);
  assert.equal(
    /^ask one small question about /.test(brief.next_operation),
    false,
    `${context}: next_operation fell back to generic question`,
  );
  assert.equal(
    /^target /.test(brief.next_operation),
    false,
    `${context}: next_operation fell back to target label`,
  );
  assert.equal(
    /^cibler /.test(brief.next_operation),
    false,
    `${context}: next_operation fell back to French target label`,
  );
  assert.equal(brief.depth_budget, 1, `${context}: depth_budget must be 1`);
  assert.equal(brief.response_contract?.ask_one_question, true, `${context}: ask_one_question contract missing`);
  assert.equal(brief.response_contract?.plain_math_only, true, `${context}: plain_math_only contract missing`);
  assert.equal(brief.response_contract?.no_final_answer, true, `${context}: no_final_answer contract missing`);
  assert.ok(Array.isArray(brief.completed_steps), `${context}: completed_steps must be array`);
  assert.ok(Array.isArray(brief.prior_evidence), `${context}: prior_evidence must be array`);
  assert.ok(Array.isArray(brief.forbid), `${context}: forbid must be array`);
  assert.ok(Array.isArray(brief.leakage_guardrails), `${context}: leakage_guardrails must be array`);
  if (Array.isArray(cart.solution_path) && cart.solution_path.length > 0) {
    assert.ok(brief.strategy_slice.length > 0, `${context}: missing strategy_slice`);
  }
  const formatted = formatTutorBriefForPrompt(brief);
  assert.ok(formatted.includes('TUTOR BRIEF'), `${context}: formatted prompt missing header`);
  assert.ok(formatted.includes('Response contract'), `${context}: formatted prompt missing response contract`);
  assert.ok(formatted.includes('Next operation:'), `${context}: formatted prompt missing next operation`);
}

function assertPromptContract(prompt, activeId, context) {
  assert.ok(prompt.includes('TUTOR BRIEF (hidden from student):'), `${context}: prompt missing TutorBrief block`);
  assert.ok(prompt.includes('Response contract:'), `${context}: prompt missing response contract`);
  assert.ok(prompt.includes('- Ask one question: yes'), `${context}: prompt missing one-question contract`);
  assert.ok(prompt.includes('- Max micro-moves: 1'), `${context}: prompt missing micro-move contract`);
  assert.ok(prompt.includes('- Plain math only: yes'), `${context}: prompt missing plain-math contract`);
  assert.ok(prompt.includes('- No final answer: yes'), `${context}: prompt missing no-final-answer contract`);
  assert.ok(prompt.includes('Next operation:'), `${context}: prompt missing next operation`);
  assert.ok(prompt.includes('Active step:'), `${context}: prompt missing active step`);
  assert.ok(prompt.includes('Step meaning:'), `${context}: prompt missing active step meaning`);
  assert.equal(prompt.includes('(complete)'), false, `${context}: prompt treated active ${activeId} as complete`);
}

function verifyBankWideBriefContracts() {
  const files = cartridgeFiles();
  assert.equal(files.length, 47, `expected 47 cartridges, found ${files.length}`);

  let conceptCount = 0;
  const typeCounts = new Map();
  for (const file of files) {
    const cart = readJson(file);
    const order = cart.concept_order || Object.keys(cart.concepts || {});
    assert.ok(order.length > 0, `${file}: missing concept order`);
    typeCounts.set(cart.question_type, (typeCounts.get(cart.question_type) || 0) + 1);

    for (let index = 0; index < order.length; index += 1) {
      const activeId = order[index];
      const previous = order.slice(0, index);
      const session = makeSession(cart, activeId, previous);
      const ledger = reconcileEvidenceLedger(cart, session, { locale: 'en' });

      for (const locale of ['en', 'fr']) {
        const brief = buildTutorBrief(cart, session, ledger, {
          locale,
          activeStepId: activeId,
        });
        assert.equal(brief.active_step_id, activeId, `${file}:${activeId}:${locale}: wrong active step`);
        assertBriefContract(cart, brief, `${file}:${activeId}:${locale}`);

        const prompt = buildTutorPrompt(cart, session, locale, activeId, {
          latestMessage: '',
          forceTutorBrief: true,
          studentMove: { class: 'productive' },
        });
        assertPromptContract(prompt, activeId, `${file}:${activeId}:${locale}`);
      }

      conceptCount += 1;
    }
  }

  for (const requiredType of [
    'algebra',
    'composite',
    'geometry',
    'linear_relations',
    'statistics',
    'trigonometry',
  ]) {
    assert.ok(typeCounts.get(requiredType) > 0, `missing question_type coverage: ${requiredType}`);
  }

  return { cartridgeCount: files.length, conceptCount };
}

const s4q17 = readJson('data/cartridges/sec4/s4q17_trapezoid_area.json');
const s4q18 = readJson('data/cartridges/sec4/s4q18_triangle_areas.json');
const s4q21 = readJson('data/cartridges/sec4/s4q21_equivalent_figures.json');
const s3q05 = readJson('data/cartridges/sec3/s3q05_rectangular_prism.json');

const heightSession = makeSession(s4q17, 'finds_height', [
  'understands_goal',
  'finds_bc_and_ab',
  'finds_ab',
  'sets_angle_d_sine_law',
  'computes_sin_d',
  'finds_angle_d',
  'finds_bd',
]);
heightSession.history.push({ role: 'user', content: 'h^2 = 473.4' });

const heightLedger = reconcileEvidenceLedger(s4q17, heightSession, { locale: 'en' });
assert.equal(heightLedger.quantities.h2.value, 473.4);
assert.equal(heightLedger.last_relation, 'pythagorean');

const heightBrief = buildTutorBrief(s4q17, heightSession, heightLedger, {
  locale: 'en',
  activeStepId: 'finds_height',
});
assert.match(heightBrief.next_operation, /square root/);
assert.ok(heightBrief.forbid.some((item) => item.includes('offset')));
assert.ok(heightBrief.prior_evidence.some((item) => item.includes('h2 = 473.4')));

const areaSession = makeSession(s4q17, 'computes_area', [
  'understands_goal',
  'finds_bc_and_ab',
  'finds_ab',
  'sets_angle_d_sine_law',
  'computes_sin_d',
  'finds_angle_d',
  'finds_bd',
  'finds_height',
]);
areaSession.history.push({ role: 'user', content: 'Area = (70.45 + 90) * 21.75 / 2' });
const areaLedger = reconcileEvidenceLedger(s4q17, areaSession, { locale: 'en' });
const areaBrief = buildTutorBrief(s4q17, areaSession, areaLedger, {
  locale: 'en',
  activeStepId: 'computes_area',
});
assert.equal(areaLedger.last_relation, 'area_formula');
assert.match(areaBrief.next_operation, /evaluate the area formula/);

const zeroQuadraticSession = makeSession(s4q21, 'forms_zero_quadratic', [
  'understands_goal',
  'writes_area_equation_a',
  'simplifies_perimeter_b',
  'substitutes_into_area',
]);
const zeroQuadraticLedger = reconcileEvidenceLedger(s4q21, zeroQuadraticSession, { locale: 'en' });
const zeroQuadraticBrief = buildTutorBrief(s4q21, zeroQuadraticSession, zeroQuadraticLedger, {
  locale: 'en',
  activeStepId: 'forms_zero_quadratic',
});
assert.match(zeroQuadraticBrief.next_operation, /^form the equation/);
assert.equal(/^target /.test(zeroQuadraticBrief.next_operation), false);

const s4q18JnpSession = makeSession(s4q18, 'sets_up_jnp_sine_ratio');
const s4q18JnpBrief = buildTutorBrief(s4q18, s4q18JnpSession, {}, {
  locale: 'en',
  activeStepId: 'sets_up_jnp_sine_ratio',
});
assert.match(s4q18JnpBrief.next_operation, /opposite\/hypotenuse/);
assert.match(s4q18JnpBrief.next_operation, /numeric value/);
assert.equal(/opposite\/adjacent/.test(s4q18JnpBrief.next_operation), false);

const s4q18SumSession = makeSession(s4q18, 'sum_group_1', [
  'sets_up_jnp_sine_ratio',
  'area_JNP',
  'area_VTS',
]);
const s4q18SumBrief = buildTutorBrief(s4q18, s4q18SumSession, {}, {
  locale: 'en',
  activeStepId: 'sum_group_1',
});
assert.match(s4q18SumBrief.strategy_slice.join('\n'), /Sum Group 1/);
assert.equal(/Area VPS/.test(s4q18SumBrief.strategy_slice.join('\n')), false);

const s4q18JpvPathSession = makeSession(s4q18, 'sets_up_jpv_path', [
  'sets_up_jnp_sine_ratio',
  'area_JNP',
  'area_VTS',
  'sum_group_1',
  'area_VPS',
]);
const s4q18JpvPathBrief = buildTutorBrief(s4q18, s4q18JpvPathSession, {}, {
  locale: 'en',
  activeStepId: 'sets_up_jpv_path',
});
assert.match(s4q18JpvPathBrief.strategy_slice.join('\n'), /Phase D/);
assert.match(s4q18JpvPathBrief.strategy_slice.join('\n'), /cosine law/);

const defaultPrompt = buildTutorPrompt(s4q17, heightSession, 'en', 'finds_height', {
  latestMessage: 'h^2 = 473.4',
});
assert.ok(defaultPrompt.includes('TUTOR BRIEF'));
assert.ok(defaultPrompt.includes('Next operation: take the square root of h^2 to get h'));
assert.ok(defaultPrompt.includes('FINAL RESPONSE CONTRACT (mandatory)'));
assert.ok(defaultPrompt.includes('at most 60 words'));
assert.ok(defaultPrompt.includes('exactly one student-facing question'));

const briefPrompt = buildTutorPrompt(s4q17, heightSession, 'en', 'finds_height', {
  latestMessage: 'h^2 = 473.4',
  forceTutorBrief: true,
});
assert.ok(briefPrompt.includes('TUTOR BRIEF'));
assert.ok(briefPrompt.includes('Next operation: take the square root of h^2 to get h'));

const frenchPrompt = buildTutorPrompt(s4q17, heightSession, 'fr', 'finds_height', {
  latestMessage: 'h² = 473,4',
});
assert.match(frenchPrompt, /aucun délimiteur LaTeX/i);
assert.doesNotMatch(frenchPrompt, /Préserve les expressions LaTeX/i);

const compactFrenchRepair = buildTutorGuardRepairPrompt({
  locale: 'fr',
  activeStepId: 'expands_first_square',
  failureCodes: ['premastery_reply_without_question', 'latex_in_reply', 'blocked_future_step_answer_reveal'],
});
assert.match(compactFrenchRepair, /UNIQUEMENT UNE courte question socratique/i);
assert.match(compactFrenchRepair, /24 mots ou moins/);
assert.match(compactFrenchRepair, /aucun LaTeX/);
assert.match(compactFrenchRepair, /étape ultérieure/);
assert.doesNotMatch(compactFrenchRepair, /PROBLEM \(reference only\)/);

const s3Session = makeSession(s3q05, 'computes_surface_area', [
  'understands_goal',
  'finds_base_area',
  'finds_base_perimeter',
]);
const s3Ledger = reconcileEvidenceLedger(s3q05, s3Session, {
  locale: 'en',
  message: 'The surface area is 10x^2 + 18x + 4',
});
const s3Brief = buildTutorBrief(s3q05, s3Session, s3Ledger, {
  locale: 'en',
  activeStepId: 'computes_surface_area',
});
assert.equal(s3Brief.question_id, 's3q05');
assert.equal(s3Brief.question_type, 'geometry');
assert.ok(s3Brief.active_step_label);

const bank = verifyBankWideBriefContracts();
console.log(`verify-tutor-brief: PASS (${bank.cartridgeCount} cartridges, ${bank.conceptCount} concepts)`);
