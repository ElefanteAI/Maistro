/** Source-specific diagnostic, never a question-specific runtime branch.
 * Reproduces original Q17 geometry independently of the cartridge answer key.
 * Original files remain unchanged. RED means authored teaching disagrees with
 * the marked geometry; do not change the expected computation to pass a key.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildSessionAtBlockedConcept } from '../lib/session-fixture.js';
import { buildTutorPrompt } from '../lib/tutor-prompt.js';
const sources = [
  ['Documentation/Secondary4/Sec 4 Math SO.docx', '25d5f4f071bd41187970f275c9bb12b6632c32e26e512d0c9e37f273d0f6c181'],
  ['Documentation/Secondary4/Sec 4 Math SO Solutions.docx', '1d50788e6d07d4798de56bd2f1874fbb7e921583a2e0f4cd8e43a684791353c5'],
  ['tmp/source-relation-audit-01/original-source-q17-image25.png', 'a5ade94dd9d723775da1ab8a6227e85e21416e4aa2f0ff37da1afa83be1bc66c'],
];
for (const [path, hash] of sources) {
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), hash,
    `${path}: original source changed; re-inspect its OMML and diagram`);
}
// Prompt DOCX image25: AB perpendicular BC, BAC=55°, AC=86,
// ABD=135°, AD=73, and trapezoid bases BC || DE with DE=90.
// Solution DOCX body paragraphs 237–244 assume offset=DE−BC without
// a marked CE perpendicularity. That assumption is not licensed by the givens.
const rad = degrees => degrees * Math.PI / 180;
const ab = 86 * Math.cos(rad(55));
const bc = 86 * Math.sin(rad(55));
const angleD = Math.asin(ab * Math.sin(rad(135)) / 73);
const angleA = Math.PI - rad(135) - angleD;
const bd = 73 * Math.sin(angleA) / Math.sin(rad(135));
const acuteBaseAngle = 135 - 90;
const height = bd * Math.sin(rad(acuteBaseAngle));
// Independent coordinate derivation: D=(-h,-h), B=(0,0), A=(0,AB).
const coordinateHeight = (-ab + Math.sqrt(2 * 73 ** 2 - ab ** 2)) / 2;
assert.ok(Math.abs(height - coordinateHeight) < 1e-10, 'two independent derivations must agree');
const area = (bc + 90) * height / 2;
const unsupportedBaseDifference = 90 - bc;
const requiredHorizontalProjection = bd * Math.cos(rad(acuteBaseAngle));
const unsupportedOffsetHeight = Math.sqrt(bd ** 2 - unsupportedBaseDifference ** 2);
const unsupportedOffsetArea = (bc + 90) * unsupportedOffsetHeight / 2;

assert.ok(Math.abs(unsupportedBaseDifference - requiredHorizontalProjection) > 1,
  'negative control: DE - BC must not coincide with BD horizontal projection');
assert.ok(Math.abs(unsupportedOffsetHeight - height) > 1,
  'negative control: the unmarked CE-perpendicular assumption must change the height materially');

const cart = JSON.parse(readFileSync('data/cartridges/sec4/s4q17_trapezoid_area.json', 'utf8'));
assert.equal(cart.problem_text.en, '17. THE AREA OF THE TRAPEZOID\nThe following diagram is given:\n\nWhat is the area of trapezoid BCED?',
  'original source stem must remain unchanged');
for (const markedGiven of ['55°', '86 cm', '135°', '73 cm', '90 cm']) {
  assert.ok(cart.diagram.svg.includes(markedGiven), `crafted diagram lost original given ${markedGiven}`);
}
const authored = cart.concepts.finds_height.numeric_validation;
assert.ok(Math.abs(authored.expected - height) <= authored.tolerance,
  `cartridge height ${authored.expected} contradicts marked geometry ${height}`);
const authoredArea = cart.concepts.computes_area.numeric_validation;
assert.ok(Math.abs(authoredArea.expected - area) <= authoredArea.tolerance,
  `cartridge area ${authoredArea.expected} contradicts marked geometry ${area}`);
assert.ok(Math.abs(1757.48 - authoredArea.expected) > authoredArea.tolerance,
  'negative control: the original answer-key result must not pass corrected numeric validation');
assert.equal(cart.concepts.finds_height.proportion_validation?.type, 'trig_ratio');
assert.equal(cart.concepts.finds_height.proportion_validation?.fn, 'sin');
assert.ok(cart.concepts.finds_height.proportion_validation?.angle?.includes('45'));
assert.deepEqual(cart.concepts.finds_height.depends_on, ['finds_bd']);
assert.deepEqual(cart.concepts.computes_area.depends_on, ['finds_height', 'finds_bc_and_ab']);
assert.equal(cart.final_answer, '≈ 1659.15 cm²');
assert.match(cart.concepts.finds_height.formula_explanation.en, /sin\(45°\)\s*=\s*h\/BD/);
assert.doesNotMatch(cart.concepts.finds_height.formula_explanation.en, /90\s*[−-]\s*70\.45|offset/i);

const exactHeightClarification = `I tried using the angle at B, but I'm not sure I'm applying it correctly. In triangle ABD, I know AD = 73 cm and angle ABD = 135°. If I drop a perpendicular from D down to the line through B and C, I get a right triangle, but I don't know the angle at D or the length of BD.

The tutor's hint makes me think the height might be related to AD and the 135° angle somehow — maybe h = AD × sin(something)? But which angle? If I use angle ABD = 135°, sin(135°) = sin(45°) ≈ 0.707, so 73 × 0.707 ≈ 51.6 cm. But that doesn't feel right because 135° is the angle at B inside triangle ABD, not the angle the side AD makes with the vertical.

Could you clarify: when you say "express the height using AD and angle ABD," are we meant to use the supplementary angle (180° − 135° = 45°) or is there a different triangle relationship I should be looking at? I want to make sure I'm setting up the right trigonometric ratio before I compute anything.`;
const heightReference = cart.conversation_anchors.clarification_responses.height;
assert.match(heightReference.en, /line containing BC/);
assert.match(heightReference.en, /h = BD × sin\(45°\)/);
assert.match(heightReference.en, /AD is not the side being projected/);
assert.match(heightReference.fr, /h = BD × sin\(45°\)/);
assert.doesNotMatch(heightReference.en, /∠CBD\s*=\s*45°|angle CBD[^.]*45°/i,
  '45° is the acute angle with the base line, not the interior angle CBD');
assert.doesNotMatch(`${heightReference.en}\n${heightReference.fr}`, /20[.,]68|29[.,]25|1659[.,]15/,
  'clarification must explain the relationship without leaking computed results');

function heightPrompt(testCart, activeStepId = 'sets_angle_d_sine_law') {
  const session = buildSessionAtBlockedConcept(testCart, activeStepId);
  return buildTutorPrompt(testCart, session, 'en', activeStepId, {
    latestMessage: exactHeightClarification,
    studentMove: { class: 'productive', meta: { explanation_request: true } },
    attempt: { kind: 'unverified_task', level: 'none', clarificationRequest: true },
  });
}

const prompt = heightPrompt(cart);
assert.match(prompt, /RELEVANT AUTHORED EXPLANATIONS \(reference, not a script or earned learner evidence/);
assert.ok(prompt.includes(heightReference.en),
  'exact recorded learner clarification must receive the source-backed height relationship');
assert.doesNotMatch(prompt, /20\.68|29\.25|1659\.15/,
  'prompt context must not leak the missing computed height, diagonal, or area');

const renamed = structuredClone(cart);
renamed.question_id = 'transfer_geometry_question';
const oldStep = 'sets_angle_d_sine_law';
const renamedStep = 'establishes_target_relation';
renamed.concepts[renamedStep] = renamed.concepts[oldStep];
delete renamed.concepts[oldStep];
renamed.concept_order = renamed.concept_order.map(id => id === oldStep ? renamedStep : id);
for (const concept of Object.values(renamed.concepts)) {
  concept.depends_on = (concept.depends_on || []).map(id => id === oldStep ? renamedStep : id);
}
assert.ok(heightPrompt(renamed, renamedStep).includes(heightReference.en),
  'clarification matching must transfer without a question or concept ID branch');

console.log(JSON.stringify({
  marked_geometry: { ab, bc, bd, acuteBaseAngle, height, coordinateHeight, area },
  disproven_answer_key_assumption: {
    unsupportedBaseDifference,
    requiredHorizontalProjection,
    unsupportedOffsetHeight,
    unsupportedOffsetArea,
    originalRoundedAnswer: 1757.48,
  },
  affected_authored_references: [
    'Sec 4 Math SO Solutions.docx OMML body paragraphs 223-244',
    'Sec 4 Math SO Solutions.md lines 387-451',
    's4q17 strategy_overview/final_answer/solution_path[11-17]',
    's4q17 diagram.description/guardrails/final_reflection[1]/formulas',
    's4q17 concepts.finds_height and concepts.computes_area',
  ],
}, null, 2));
console.log('SOURCE GEOMETRY CONSISTENCY: GREEN (two independent positive derivations; wrong-offset negative)');
