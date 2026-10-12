import { createHash } from 'node:crypto';
import {
  keywordMatch,
  leakagePhraseRegExp,
  normalizeUnicode,
  numericValueMatch,
  extractNumericValues,
  stripInternalTrackerLanguage,
} from './matching.js';
import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { conceptHasEvidence, evidenceRequiresNumeric, findNumericMismatchFeedback, isAnswerConceptId } from './concept-evidence.js';
import { adoptedMisconceptionTrigger, isVolumeConfusionMessage } from './misconception-triggers.js';
import { POSITIVE_ACKNOWLEDGEMENT_RE } from './session-metrics.js';
import { humanizeConceptId } from './session-progress.js';
import { statesExpectedNumericResult } from './evidence-provenance.js';
import { normalizeNumberWords, UNPARSED_NUMBER } from './number-words.js';
import { authoredAdditiveTerms, bindSourceSubtask, explicitValueLists, hasGroundedOperation, sourceFrequencyClaims, sourceSubtaskAttempt, teachingOperation, verifiedAdditiveRemainder } from './recovery-action.js';
import { resolveSourceGrouping } from './recovery-action.js';
import { classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';
import { directClarificationTopic, findDirectClarificationReply } from './clarification-routing.js';
import { classifyStepAttempt } from './step-attempt.js';
import { evidenceValidationSpecs } from './evidence-validator-registry.js';
import { quantityClaimsEvidence, assessQuantityClaim, quantityAssertionText } from './quantity-claim-evidence.js';
import { scopedQuantityComponents } from './concept-evaluator.js';
import { algebraicEvidenceClaims, evaluateMathExpression, expressionEquivalentEvidence, expressionHasRequiredFormClaim } from './algebraic-equivalence.js';
import { evaluateExactPolynomialRelation } from './learner-math-assessment.js';
import {
  assertionClauses,
  numericResultAssertionStatus,
  numericValueNegatedNear,
} from './numeric-result-evidence.js';
import { matchesWrongCosineLawSideAssignment } from './cosine-law-claim.js';
import { resolveQuantityTaskSubject } from './quantity-task-subject.js';
import { acceptedSolutionCompletion, isLessonComplete, solutionCompletionContractError } from './solution-completion.js';

/** Resolve a current-own exact equality against the complete source relation.
 * The relation pair owns mathematical truth; transformation prose supplies
 * local help only. A mixed display string is never used as math authority. */
export function boundSemanticFactAssistance(cart, interpretation, {
  message, turn, turnRequestId, contextualMathCandidates = [], locale = DEFAULT_LOCALE,
} = {}) {
  const binding = interpretation?.binding;
  if (interpretation?.inquiryScope !== 'current_own'
    || !binding || binding.turn !== turn || binding.turnRequestId !== turnRequestId
    || typeof message !== 'string'
    || binding.messageSha256 !== createHash('sha256').update(message).digest('hex')
    || typeof interpretation.quote !== 'string' || !message.includes(interpretation.quote)) return null;

  const problem = cart?.problem_contract?.mathematical_problem;
  if (typeof problem?.source_expression !== 'string') return null;
  const compare = (left, right, variables) => evaluateExactPolynomialRelation(left, right, variables, {
    role: 'tutor', ownership: 'authored_source', provenance: 'tutor_supplied',
  });
  // The bound interpretation establishes conversational ownership, not math
  // truth. Existing current-message math candidates can locate a source help
  // topic only; the complete source relation below owns all delivered math.
  const topicVariables = [...new Set((problem.relationships || [])
    .flatMap(item => Array.isArray(item.variables) ? item.variables : []))];
  if (!topicVariables.length) return null;
  const candidateInputs = (Array.isArray(contextualMathCandidates) ? contextualMathCandidates : [])
    .map(item => item?.reference_expression)
    .filter(value => typeof value === 'string' && value.trim())
    .flatMap(value => algebraicEvidenceClaims(value, { variables: topicVariables }, { learnerCandidate: true })
      .map(claim => claim.text));
  if (!candidateInputs.length) return null;
  const eligible = (problem.relationships || []).filter(item => item?.origin === 'source_solution'
    && !['source_result', 'choice_match'].includes(item?.role)
    && typeof item.id === 'string' && typeof item.input === 'string' && typeof item.output === 'string');
  const matches = eligible.filter(item => {
    const variables = Array.isArray(item.variables) && item.variables.length ? item.variables : ['x'];
    return candidateInputs.some(candidate => {
      const verdict = compare(candidate, item.input, variables);
      return verdict.status === 'supported' && verdict.relation === 'equivalent';
    });
  });
  if (matches.length !== 1) return null;
  const relation = matches[0];
  const variables = Array.isArray(relation.variables) && relation.variables.length ? relation.variables : ['x'];
  const inputSupported = compare(relation.input, relation.input, variables);
  const outputSupported = compare(relation.output, relation.output, variables);
  const sourcePair = compare(relation.input, relation.output, variables);
  if (inputSupported.status !== 'supported' || outputSupported.status !== 'supported'
    || sourcePair.status !== 'supported' || sourcePair.relation !== 'equivalent') return null;
  const wholeProblem = compare(relation.input, problem.source_expression, variables);
  if (wholeProblem.status === 'supported' && wholeProblem.relation === 'equivalent') return null;

  const transformations = (cart?.problem_contract?.transformations?.items || [])
    .filter(item => item?.origin === 'source_solution' && item.relationship_id === relation.id);
  if (transformations.length !== 1) return null;
  const transform = transformations[0];
  if (typeof transform.id !== 'string' || !transform.id
    || (cart.problem_contract.transformations.items || []).filter(item => item?.id === transform.id).length !== 1) return null;
  const before = pick(transform.before, locale).value;
  const after = pick(transform.after, locale).value;
  const justification = pick(transform.justification, locale).value;
  const help = pick(transform.help, locale).value;
  if (typeof before !== 'string' || typeof after !== 'string'
    || ![justification, help].every(value => typeof value === 'string' && value.trim())) return null;
  const beforeVerdict = compare(before, relation.input, variables);
  if (beforeVerdict.status !== 'supported' || beforeVerdict.relation !== 'equivalent') return null;

  // Retain the display assessment separately. Only an exact complete equality
  // can be marked verified; its contents never replace the typed relation.
  const displayed = after.split('=');
  const displayInput = displayed.length === 2 ? compare(displayed[0].trim(), relation.input, variables) : null;
  const displayOutput = displayed.length === 2 ? compare(displayed[1].trim(), relation.output, variables) : null;
  const displayStatus = displayInput?.status === 'supported' && displayInput.relation === 'equivalent'
    && displayOutput?.status === 'supported' && displayOutput.relation === 'equivalent'
    ? 'verified_reference' : 'rejected_unassessed';
  const mathematicalFact = `${relation.input} = ${relation.output}`;
  return {
    relationId: relation.id,
    transformationId: transform.id,
    mathematicalFact,
    mathematicalFactSha256: createHash('sha256').update(mathematicalFact).digest('hex'),
    correction: `${mathematicalFact}. ${justification} ${help}`,
    displayReference: after,
    displayStatus,
  };
}

const LATEX_DISPLAY_RE = /\\\[|\\\]|\\\(|\\\)|\$\$/;
const PROHIBITED_ANGLE_RE = /\bnot\s+(\d+)\s*°/gi;

export function tutorReplyHasLatex(text) {
  return LATEX_DISPLAY_RE.test(String(text || ''));
}

export function parseDiagramProhibitedAngles(diagramDesc) {
  const text = String(diagramDesc || '');
  const degrees = new Set();
  let match;
  const re = new RegExp(PROHIBITED_ANGLE_RE.source, 'gi');
  while ((match = re.exec(text)) !== null) {
    const deg = Number(match[1]);
    if (Number.isFinite(deg)) degrees.add(deg);
  }
  return [...degrees];
}

function claimMatchText(text) {
  return normalizeUnicode(String(text || '').toLowerCase());
}

function negatesClaim(text, trigger) {
  const raw = claimMatchText(text);
  const needle = claimMatchText(trigger).trim();
  if (!needle || needle.length < 4) return false;
  const slice = needle.slice(0, Math.min(needle.length, 32));
  const escaped = slice.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`\\b(?:not|no|isn'?t|never|nor|don'?t)\\b[^.!?]{0,48}${escaped}`, 'i').test(raw)) {
    return true;
  }
  const idx = raw.indexOf(slice);
  if (idx > 0) {
    const before = raw.slice(Math.max(0, idx - 24), idx);
    if (/\b(?:not|no|isn'?t|never|nor|don'?t)\s*$/.test(before)) return true;
  }
  return false;
}

export function tutorContradictsDiagramAngles(text, diagramDesc) {
  const prohibitions = parseDiagramProhibitedAngles(diagramDesc);
  if (!prohibitions.length) return null;
  const lower = String(text || '').toLowerCase();
  for (const deg of prohibitions) {
    const patterns = [
      new RegExp(`\\b${deg}\\s*°`),
      new RegExp(`\\b(?:cos|sin|tan)\\s*\\(\\s*${deg}\\b`, 'i'),
      new RegExp(`\\bangle\\s+(?:\\w+\\s+){0,3}(?:is|=)\\s*${deg}\\b`, 'i'),
    ];
    if (patterns.some(re => re.test(lower))) {
      return { code: 'diagram_angle_contradiction', degree: deg };
    }
  }
  return null;
}

/**
 * A trigonometric ratio must never be routed through a RIGHT angle.
 *
 * Recorded live failure (s4q17, Gemma 4, turn 5): "To find AB, what
 * trigonometric ratio connects the side AB, the hypotenuse AC, and the angle
 * ABC?" The cartridge's own diagram description states `angle ABC = 90°`.
 * sin(90) = 1, so that ratio would yield AB = AC = 86 instead of the source
 * value 49.33. The previous turn had correctly used angle ACB, so this is a
 * regression inside one lesson, and it is the class of error a learner cannot
 * detect unaided.
 *
 * Fully declarative: the right-angle vertices are read from the cartridge
 * diagram description, so this applies to every cartridge that documents one and
 * needs no question-specific data. Legitimate mentions survive — naming the right
 * angle, or using it to identify the hypotenuse, is correct teaching. Only
 * *pairing it with a sin/cos/tan ratio* is rejected.
 */
export function parseDiagramRightAngles(diagramDesc) {
  const text = String(diagramDesc || '');
  const vertices = new Set();
  // "angle ABC = 90°" names the angle by three letters; the VERTEX is the middle
  // one. "right angle at D" names the vertex directly. Normalizing to the vertex
  // letter is what makes the check work for any naming order (ABC and CBA are
  // the same angle at B).
  for (const match of text.matchAll(/angle\s+([A-Z]{1,3})\s*(?:=|is)\s*90\b/gi)) {
    const label = match[1].toUpperCase();
    vertices.add(label.length === 3 ? label[1] : label[0]);
  }
  for (const match of text.matchAll(/right[- ]angle(?:\s+marker)?\s+(?:at|in)\s+([A-Z])\b/gi)) {
    vertices.add(match[1].toUpperCase());
  }
  for (const match of text.matchAll(/right\s+angle\s+is\s+(?:at\s+)?([A-Z])\b/gi)) {
    vertices.add(match[1].toUpperCase());
  }
  return [...vertices];
}

export function tutorRoutesRatioThroughRightAngle(text, diagramDesc) {
  const rightAngles = parseDiagramRightAngles(diagramDesc);
  if (!rightAngles.length) return null;
  // Strip markdown emphasis so **ABC** is read as ABC. Tutor replies routinely
  // bold the objects they name, and the guard must judge the mathematics.
  const raw = normalizeUnicode(String(text || '')).replace(/[*_`]+/g, '');
  if (!/\b(?:sin|cos|tan|sine|cosine|tangent|ratio|rapport)\b/i.test(raw)) {
    return null;
  }
  for (const vertex of rightAngles) {
    // The right angle named as a bare vertex (angle B) or by three letters with
    // that vertex in the middle (angle ABC / angle CBA).
    const named = [
      new RegExp(`\\bangle\\s+${vertex}\\b`, 'i'),
      new RegExp(`\\b(?:sin|cos|tan)\\s*\\(\\s*${vertex}\\s*\\)`, 'i'),
      new RegExp(`\\bangle\\s+[A-Z]${vertex}[A-Z]\\b`, 'i'),
      new RegExp(`\\b(?:sin|cos|tan)\\s*\\(\\s*[A-Z]${vertex}[A-Z]\\s*\\)`, 'i'),
    ];
    if (!named.some(re => re.test(raw))) continue;

    // A right angle is not forbidden territory. sin(90°) = 1 is true and useful:
    // the SINE LAW legitimately pairs a side with its opposite right angle, and
    // naming the right angle is how the hypotenuse gets identified. Blocking
    // every ratio that mentions it would suppress correct mathematics, which is
    // a worse failure than the one this guard exists to catch.
    //
    // What is always FALSE is the right-triangle SOHCAHTOA pattern: relating a
    // LEG to the HYPOTENUSE through the right angle itself. sin(90) = 1 would
    // force leg = hypotenuse. That specific relationship is the defect.
    if (isSineLawFraming(raw)) continue;

    // Allowed: declaring that this angle IS the right angle, or using it to
    // identify the hypotenuse.
    const declaresRight = new RegExp(`angle\\s+[A-Z]?${vertex}[A-Z]?\\s*(?:=|is)\\s*90`, 'i').test(raw)
      || new RegExp(`right\\s+angle[^.?!]{0,24}\\b[A-Z]?${vertex}[A-Z]?\\b`, 'i').test(raw)
      || /\bsin\s*\(\s*90\s*(?:°|degrees?)?\s*\)\s*=\s*1\b/i.test(raw);
    if (declaresRight) continue;

    // Only flag when the reply ties a leg to the hypotenuse through this angle.
    if (!mentionsHypotenuseRatio(raw)) continue;
    return { code: 'ratio_through_right_angle', vertex };
  }
  return null;
}

/**
 * Sine-law / sine-rule framing, where pairing a side with its opposite angle is
 * correct even when that angle is 90°.
 */
function isSineLawFraming(text) {
  if (/\b(?:sine|sin)\s*(?:law|rule)\b|\bloi\s+des\s+sinus\b|\br[eè]gle\s+des\s+sinus\b/i.test(text)) return true;
  // The structural signature a/sin(X) = b/sin(Y): two side-over-sine ratios.
  const proportions = text.match(/\b[A-Za-z]{1,3}\s*\/\s*sin\s*\(/gi) || [];
  if (proportions.length >= 2) return true;
  // sin(X)/a = sin(Y)/b reciprocal form.
  const reciprocal = text.match(/\bsin\s*\(\s*[A-Za-z0-9]{1,4}\s*\)\s*\/\s*[A-Za-z0-9]{1,3}/gi) || [];
  return reciprocal.length >= 2;
}

/** True when the reply relates a side to the hypotenuse via a trig ratio. */
function mentionsHypotenuseRatio(text) {
  if (/\bhypotenuse|\bhypot[eé]nuse/i.test(text)) return true;
  // sin(X) = AB/AC style: an explicit side-over-side ratio.
  if (/\b(?:sin|cos|tan)\s*\([^)]*\)\s*=\s*[A-Za-z]{1,3}\s*\/\s*[A-Za-z]{1,3}/i.test(text)) return true;
  // "use the sine of angle B to find AB" — a SOHCAHTOA instruction naming a
  // single target side. Without the sine-law framing already excluded above,
  // taking a plain sine of the right angle can only be the leg/hypotenuse error.
  return /\b(?:sine|cosine|tangent|sin|cos|tan)\s+of\s+(?:the\s+)?angle\b[^.?!]{0,40}\b(?:find|calculate|compute|get)\b/i.test(text)
    || /\buse\s+(?:the\s+)?(?:sine|cosine|tangent)\b[^.?!]{0,60}\bto\s+(?:find|calculate|compute)\b/i.test(text);
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function uniqueStrings(values) {
  return [...new Set(values.map(v => String(v || '').trim()).filter(Boolean))];
}

function sideKey(side) {
  return String(side || '').toUpperCase().replace(/[^A-Z]/g, '').split('').sort().join('');
}

function sideRegexSource(side) {
  const value = String(side || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (value.length !== 2) return null;
  return `(?:${escapeRegExp(value)}|${escapeRegExp([...value].reverse().join(''))})`;
}

function targetAngleNames(cart, locale = DEFAULT_LOCALE) {
  const sources = [
    pick(cart?.problem_text, locale).value,
    pick(cart?.problem_text, DEFAULT_LOCALE).value,
    pick(cart?.strategy_overview, locale).value,
    pick(cart?.strategy_overview, DEFAULT_LOCALE).value,
  ].join('\n');
  const names = [];
  const re = /(?:∠|angle\s+)([A-Z]{3})\b/gi;
  let match;
  while ((match = re.exec(sources)) !== null) {
    names.push(match[1].toUpperCase());
  }
  return uniqueStrings(names);
}

function diagramSideLabels(cart, locale = DEFAULT_LOCALE) {
  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  const sides = [];
  const re = /\b([A-Z]{2})\s*=/g;
  let match;
  while ((match = re.exec(diagramDesc)) !== null) {
    sides.push(match[1].toUpperCase());
  }
  return uniqueStrings(sides);
}

function triangleSidesFromAngle(angleName) {
  const letters = uniqueStrings(String(angleName || '').toUpperCase().replace(/[^A-Z]/g, '').split(''));
  if (letters.length !== 3) return [];
  return [
    `${letters[0]}${letters[1]}`,
    `${letters[0]}${letters[2]}`,
    `${letters[1]}${letters[2]}`,
  ];
}

function targetAngleRegexSource(angleName) {
  const angle = String(angleName || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (angle.length !== 3) return null;
  const vertex = angle[1];
  return [
    `∠\\s*${escapeRegExp(angle)}`,
    `angle\\s+${escapeRegExp(angle)}`,
    `angle\\s+${escapeRegExp(vertex)}\\b`,
    `angle\\s+at\\s+${escapeRegExp(vertex)}\\b`,
    `vertex\\s+${escapeRegExp(vertex)}\\b`,
  ].join('|');
}

function wrongOppositeSideClaimIsNegated(text, sideSource) {
  const raw = String(text || '').replace(/\*/g, '');
  return new RegExp(`\\b(?:not|no|isn'?t|never|wrong|incorrect)\\b[^.!?]{0,60}\\b${sideSource}\\b`, 'i').test(raw)
    || new RegExp(`\\b${sideSource}\\b[^.!?]{0,50}\\b(?:not|isn'?t|wrong|incorrect)\\b[^.!?]{0,40}\\b(?:opposite|across\\s+from)\\b`, 'i').test(raw);
}

function tutorContradictsTargetAngleOppositeSide(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:opposite|across\s+from|actually)\b/i.test(raw)) return null;

  for (const angleName of targetAngleNames(cart, locale)) {
    const angle = angleName.toUpperCase();
    const correctSide = `${angle[0]}${angle[2]}`;
    const angleSource = targetAngleRegexSource(angle);
    if (!angleSource) continue;

    const candidateSides = uniqueStrings([
      ...diagramSideLabels(cart, locale),
      ...triangleSidesFromAngle(angle),
    ]);
    for (const side of candidateSides) {
      if (sideKey(side) === sideKey(correctSide)) continue;
      const sideSource = sideRegexSource(side);
      if (!sideSource) continue;
      if (wrongOppositeSideClaimIsNegated(raw, sideSource)) continue;

      const sideThenOpposite = new RegExp(
        `\\b${sideSource}\\b(?:\\s*\\([^)]*\\))?[^.!?]{0,80}\\b(?:is|=|as|be|being|actually)?\\s*(?:the\\s+)?(?:side\\s+)?(?:opposite|across\\s+from)\\b[^.!?]{0,80}(?:${angleSource})`,
        'i',
      );
      const oppositeThenSide = new RegExp(
        `\\b(?:opposite|across\\s+from)\\b[^.!?]{0,80}(?:${angleSource})[^.!?]{0,80}\\b(?:(?:it'?s|it\\s+is)\\s+actually|actually|really|instead|should\\s+be|would\\s+be|is|=)\\s+(?:side\\s+)?${sideSource}\\b`,
        'i',
      );

      if (sideThenOpposite.test(raw) || oppositeThenSide.test(raw)) {
        return {
          code: 'target_angle_opposite_side_contradiction',
          angle,
          expected_side: correctSide,
          claimed_side: side,
        };
      }
    }
  }
  return null;
}

function oppositeSideForTriangleVertex(triangle, vertex) {
  const letters = String(triangle || '').toUpperCase().replace(/[^A-Z]/g, '').split('');
  const v = String(vertex || '').toUpperCase();
  if (letters.length !== 3 || !letters.includes(v)) return null;
  return letters.filter((letter) => letter !== v).join('');
}

function triangleAngleOppositeClaim(raw, triangle, vertex, claimedSide) {
  const expectedSide = oppositeSideForTriangleVertex(triangle, vertex);
  if (!expectedSide) return null;
  const sideSource = sideRegexSource(claimedSide);
  if (!sideSource || wrongOppositeSideClaimIsNegated(raw, sideSource)) return null;
  if (sideKey(claimedSide) === sideKey(expectedSide)) return null;
  return {
    code: 'triangle_angle_opposite_side_contradiction',
    triangle: String(triangle || '').toUpperCase(),
    vertex: String(vertex || '').toUpperCase(),
    expected_side: expectedSide,
    claimed_side: String(claimedSide || '').toUpperCase(),
  };
}

function tutorContradictsTriangleAngleOppositeSide(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:triangle|angle|opposite)\b/i.test(raw)) return null;
  const sideClaim = '\\b(?:opposite|across\\s+from)\\b[^.!?]{0,30}(?:to\\s+)?(?:the\\s+)?(?:side\\s+)?([A-Z]{2})\\b';
  const patterns = [
    {
      re: new RegExp(`\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,180}\\bangle\\s+at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['triangle', 'vertex', 'claimed'],
    },
    {
      re: new RegExp(`\\bangle\\s+at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,180}\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['vertex', 'triangle', 'claimed'],
    },
    {
      re: new RegExp(`\\b\\d+(?:\\.\\d+)?\\s*°?\\s*(?:angle\\s+)?(?:is\\s+)?at\\s+(?:vertex\\s+)?([A-Z])\\b[^.!?]{0,180}\\btriangle\\s+([A-Z]{3})\\b[^.!?]{0,140}${sideClaim}`, 'i'),
      order: ['vertex', 'triangle', 'claimed'],
    },
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern.re);
    if (!match) continue;
    const values = Object.fromEntries(pattern.order.map((name, index) => [name, match[index + 1]]));
    const { triangle, vertex, claimed } = values;
    const conflict = triangleAngleOppositeClaim(raw, triangle, vertex, claimed);
    if (conflict) return conflict;
  }
  return null;
}

function isAuthoredMisconceptionCorrection(text, concept, locale, key) {
  // Correction prose names the error in order to explain it. Its explicit
  // cartridge role takes precedence over a lexical trigger, not over math,
  // disclosure or other guards. Only the whole unchanged correction qualifies.
  const normalized = value => String(value || '').trim().replace(/\s+/g, ' ');
  const entries = key ? [concept?.misconceptions?.[key]] : Object.values(concept?.misconceptions || {});
  return entries.some(value => {
    const correction = pick(value, locale).value;
    return correction && normalized(text) === normalized(correction);
  });
}

export function tutorTeachesListedMisconception(text, cart, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[activeStepId];
  if (!concept?.misconceptions) return null;
  if (isAuthoredMisconceptionCorrection(text, concept, locale)) return null;
  const structural = (concept.misconception_math || []).find(rule => matchesWrongCosineLawSideAssignment(text, rule));
  if (structural) {
    return { code: 'tutor_teaches_misconception', key: structural.key, concept_id: activeStepId, trigger: 'cosine_law_side_roles' };
  }
  const lower = claimMatchText(text);
  const neutralMcListing = isNeutralMcOptionListing(text);
  for (const [wrongKey, correction] of Object.entries(concept.misconceptions)) {
    if (neutralMcListing) continue;
    // Match declared wrong assertions, not values mined from correction prose:
    // those values can be legitimate intermediate terms under another owner.
    const hit = adoptedMisconceptionTrigger(lower, wrongKey, correction, locale, concept);
    if (hit) {
      return { code: 'tutor_teaches_misconception', key: wrongKey, concept_id: activeStepId, trigger: hit };
    }
  }
  return null;
}

function sideValueMisconceptionSpec(wrongKey) {
  const normalized = normalizeUnicode(String(wrongKey || '').toLowerCase());
  const match = normalized.match(/\b(?:side|segment)?\s*([a-z]{2})\s*(?:=|≈|is|which\s+is)\s*(?:about\s+|approximately\s+|around\s+)?(\d+(?:[.,]\d+)?)(?!\s*[/a-z(])/i);
  if (!match) return null;
  return { side: match[1].toUpperCase(), value: match[2].replace(',', '.') };
}

function numberValueSource(value) {
  const [whole, decimal] = String(value || '').split('.');
  return decimal ? `${escapeRegExp(whole)}[.,]${escapeRegExp(decimal)}` : `${escapeRegExp(whole)}(?:[.,]0+)?`;
}

function sideValueMisconceptionMatch(text, wrongKey) {
  const spec = sideValueMisconceptionSpec(wrongKey);
  if (!spec) return false;
  const sideSource = sideRegexSource(spec.side);
  if (!sideSource) return false;
  const valueSource = numberValueSource(spec.value);
  const direct = new RegExp(
    `\\b(?:side|segment)?\\s*${sideSource}\\b\\s*(?:=|≈|is|equals|measures|has\\s+length(?:\\s+of)?|which\\s+is)\\s*(?:the\\s+)?(?:about\\s+|approximately\\s+|around\\s+|also\\s+)?(?:[A-Z]{2}\\s*(?:=|≈|is|equals)\\s*)?${valueSource}\\b`,
    'i',
  );
  return direct.test(String(text || ''));
}

function tutorTeachesListedSideValueMisconception(text, cart, locale = DEFAULT_LOCALE) {
  const neutralMcListing = isNeutralMcOptionListing(text);
  if (neutralMcListing) return null;
  const conceptIds = cart?.concept_order || Object.keys(cart?.concepts || {});
  for (const conceptId of conceptIds) {
    const concept = cart?.concepts?.[conceptId];
    if (!concept?.misconceptions) continue;
    for (const [wrongKey] of Object.entries(concept.misconceptions)) {
      if (!sideValueMisconceptionSpec(wrongKey)) continue;
      if (sideValueMisconceptionMatch(text, wrongKey) && !negatesClaim(text, wrongKey)) {
        return { code: 'tutor_teaches_side_value_misconception', key: wrongKey, concept_id: conceptId };
      }
    }
  }
  return null;
}

export function tutorTeachesVolumeConfusion(text, cart) {
  const raw = String(text || '').replace(/\*/g, '');
  if (!isVolumeConfusionMessage(raw)) return null;
  if (/\b(?:not|no|isn'?t|never|don'?t)\b[^.!?]{0,30}\b(?:volume|lwh|three|dimensions)\b/i.test(raw)) {
    return null;
  }
  const problem = JSON.stringify(cart?.problem_text || '') + JSON.stringify(cart?.concept_tag || '');
  const isSurfaceArea = /surface.?area|aire.?totale/i.test(problem);
  if (!isSurfaceArea && cart?.question_type !== 'geometry') return null;
  return { code: 'volume_as_surface_area', severity: 'critical' };
}

function conceptSourceTexts(cart, locale = DEFAULT_LOCALE) {
  const texts = [];
  for (const concept of Object.values(cart?.concepts || {})) {
    texts.push(
      pick(concept?.description, locale).value,
      pick(concept?.description, DEFAULT_LOCALE).value,
      pick(concept?.formula_explanation, locale).value,
      pick(concept?.formula_explanation, DEFAULT_LOCALE).value,
      pick(concept?.recovery_scaffold, locale).value,
      pick(concept?.recovery_scaffold, DEFAULT_LOCALE).value,
      concept?.numeric_validation?.feedback_if_wrong,
    );
  }
  return texts.filter(Boolean);
}

function tutorMentionsUnsupportedHypotenuse(text, cart, activeStepId, locale = DEFAULT_LOCALE) {
  const raw = String(text || '');
  if (!/\bhypotenuse\b/i.test(raw)) return null;
  if (/\b(?:not|no|isn'?t|never|don'?t)\b[^.!?]{0,40}\bhypotenuse\b/i.test(raw)) return null;
  const activeConcept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  const source = [
    pick(cart?.problem_text, locale).value,
    pick(cart?.problem_text, DEFAULT_LOCALE).value,
    pick(cart?.diagram?.description, locale).value,
    pick(cart?.diagram?.description, DEFAULT_LOCALE).value,
    pick(cart?.strategy_overview, locale).value,
    pick(cart?.strategy_overview, DEFAULT_LOCALE).value,
    pick(activeConcept?.description, locale).value,
    pick(activeConcept?.description, DEFAULT_LOCALE).value,
    pick(activeConcept?.formula_explanation, locale).value,
    pick(activeConcept?.formula_explanation, DEFAULT_LOCALE).value,
    pick(activeConcept?.recovery_scaffold, locale).value,
    pick(activeConcept?.recovery_scaffold, DEFAULT_LOCALE).value,
    activeConcept?.numeric_validation?.feedback_if_wrong,
    ...conceptSourceTexts(cart, locale),
    cart?.concept_tag,
  ].join('\n');
  if (/\bhypotenuse\b|\bright\s*(?:triangle|angle)|90\s*°|90\s+degrees|pythagorean/i.test(source)) return null;
  return { code: 'unsupported_hypotenuse_claim' };
}

function sourceBackedHypotenuseSides(cart, locale = DEFAULT_LOCALE) {
  const source = conceptSourceTexts(cart, locale).join('\n');
  const sides = [];
  const patterns = [
    /\b([A-Z]{2})\b[^.!?]{0,60}\b(?:is|as|becomes?)\s+(?:the\s+)?hypotenuse\b/gi,
    /\bhypotenuse\b[^.!?]{0,60}\b(?:is|as|becomes?)\s+(?:the\s+)?\b([A-Z]{2})\b/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source)) !== null) {
      if (/^[A-Z]{2}$/.test(match[1])) sides.push(match[1].toUpperCase());
    }
  }
  const rightTriangleRe = /\btriangle\s+([A-Z]{3})\b[\s\S]{0,240}?\b(?:right\s+angle\s+(?:is\s+)?(?:at|in)\s+([A-Z])|([A-Z])\s+is\s+a\s+right\s+angle|angle\s+droit\s+(?:est\s+)?(?:en|a)\s+([A-Z]))\b/gi;
  let match;
  while ((match = rightTriangleRe.exec(source)) !== null) {
    const side = oppositeSideForTriangleVertex(match[1], match[2] || match[3] || match[4]);
    if (side) sides.push(side);
  }
  return uniqueStrings(sides);
}

function hypotenuseLegClaimIsNegated(text, sideSource) {
  const raw = String(text || '').replace(/\*\*/g, '');
  return new RegExp(`\\b(?:not|no|never|don'?t|do\\s+not|shouldn'?t|cannot|can'?t)\\b[^.!?]{0,100}\\b${sideSource}\\b[^.!?]{0,100}\\b(?:base|height|leg|perpendicular)\\b`, 'i').test(raw)
    || new RegExp(`\\b${sideSource}\\b[^.!?]{0,80}\\b(?:not|isn'?t|wrong|incorrect)\\b[^.!?]{0,80}\\b(?:base|height|leg|perpendicular)\\b`, 'i').test(raw)
    || new RegExp(`\\b(?:base|height|leg)\\b[^.!?]{0,40}\\b(?:is|would\\s+be|should\\s+be)\\s+(?:not|never)\\s+(?:the\\s+)?${sideSource}\\b`, 'i').test(raw);
}

function tutorTreatsHypotenuseAsAreaLeg(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (!/\b(?:area|base|height|leg|perpendicular|right\s+triangle)\b/i.test(raw)) return null;
  for (const side of sourceBackedHypotenuseSides(cart, locale)) {
    const sideSource = sideRegexSource(side);
    if (!sideSource || hypotenuseLegClaimIsNegated(raw, sideSource)) continue;
    const sideAsLeg = new RegExp(`\\b${sideSource}\\b[^.!?]{0,80}\\b(?:as|is|be|being|the)\\b[^.!?]{0,40}\\b(?:base|height|leg)\\b`, 'i');
    const legIsSide = new RegExp(`\\b(?:base|height|leg)\\b[^.!?]{0,40}\\b(?:as|is|be|being|the|would\\s+be|should\\s+be|is\\s+indeed)?\\s*(?:\\(\\s*)?${sideSource}\\b`, 'i');
    if (sideAsLeg.test(raw) || legIsSide.test(raw)) {
      return { code: 'hypotenuse_as_area_leg', side };
    }
  }
  return null;
}

function declaredNumericQuantities(cart, locale = DEFAULT_LOCALE) {
  const quantities = [];
  for (const [conceptId, concept] of Object.entries(cart?.concepts || {})) {
    const validation = concept?.numeric_validation;
    const expected = Number(validation?.expected);
    const tolerance = Number(validation?.tolerance ?? 0.01);
    if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) continue;
    const aliases = uniqueStrings([
      ...pickArray(validation?.required_keywords, locale).value,
      ...pickArray(validation?.required_keywords, DEFAULT_LOCALE).value,
    ]).filter(alias => !/\d|[=≈]/u.test(alias));
    if (aliases.length) quantities.push({ conceptId, expected, tolerance, aliases });
  }
  return quantities;
}

function quantityAliasSource(alias) {
  const words = String(alias || '').trim().split(/\s+/u).filter(Boolean);
  const variants = [words.map(escapeRegExp).join('\\s+')];
  if (words.length === 2) {
    variants.push(`${escapeRegExp(words[1])}\\s+of\\s+(?:the\\s+)?${escapeRegExp(words[0])}`);
  }
  return `(?<![\\p{L}\\p{N}_])(?:${variants.join('|')})(?![\\p{L}\\p{N}_])`;
}

function distinctDeclaredQuantityIdentity(clause, activeQuantity, otherQuantity, { specificOnly = false } = {}) {
  const activeAliases = [...activeQuantity.aliases]
    .filter(alias => !specificOnly || /\s/u.test(alias))
    .sort((a, b) => b.length - a.length);
  const otherAliases = [...otherQuantity.aliases].sort((a, b) => b.length - a.length);
  const relation = String.raw`(?:is|equals?|represents?|corresponds\s+to|=)`;
  const determiner = String.raw`(?:(?:this|the)\s+)?`;
  const terminal = String.raw`(?=\s*(?:[.!?]|$|\b(?:because|since|so|therefore|which|where)\b))`;
  for (const activeAlias of activeAliases) {
    const activeSource = quantityAliasSource(activeAlias);
    for (const otherAlias of otherAliases) {
      const otherSource = quantityAliasSource(otherAlias);
      const otherIsActive = new RegExp(`${otherSource}\\s+${relation}\\s+${determiner}${activeSource}${terminal}`, 'iu');
      const activeIsOther = new RegExp(`${activeSource}\\s+${relation}\\s+${determiner}${otherSource}${terminal}`, 'iu');
      const identifiesActiveAsOther = new RegExp(`\\b(?:identif(?:y|ies|ied)|treats?|describes?)\\s+${determiner}${activeSource}\\s+as\\s+${determiner}${otherSource}${terminal}`, 'iu');
      if (otherIsActive.test(clause) || activeIsOther.test(clause) || identifiesActiveAsOther.test(clause)) {
        return { activeAlias, otherAlias };
      }
    }
  }
  return null;
}

/** Reject only an explicit identity involving a numeric quantity and a
 * differently valued source-declared quantity. Positional, perpendicular and
 * component relationships are deliberately outside this bounded contract.
 * Generic aliases are scoped to the active quantity; a non-active quantity
 * needs a specific multiword source alias. */
function tutorEquatesDistinctDeclaredQuantities(text, cart, activeStepId, locale = DEFAULT_LOCALE) {
  const quantities = declaredNumericQuantities(cart, locale);
  const active = quantities.find(quantity => quantity.conceptId === activeStepId);
  const targets = active ? [active, ...quantities.filter(quantity => quantity.conceptId !== active.conceptId)] : quantities;
  for (const target of targets) {
    for (const other of quantities) {
      if (other.conceptId === target.conceptId) continue;
      if (Math.abs(target.expected - other.expected) <= target.tolerance + other.tolerance) continue;
      for (const clause of assertionClauses(quantityAssertionText(text))) {
        const identity = distinctDeclaredQuantityIdentity(clause, target, other, {
          specificOnly: Boolean(active && target.conceptId !== active.conceptId),
        });
        if (identity) {
          return {
            code: 'source_quantity_identity_contradiction',
            concept_id: target.conceptId,
            conflicting_concept_id: other.conceptId,
            aliases: [identity.activeAlias, identity.otherAlias],
          };
        }
      }
    }
  }
  return null;
}

function tutorUsesInvalidGeometryObjectType(text) {
  const raw = String(text || '').replace(/\*\*/g, '');
  if (/\b(?:area\s+of\s+(?:the\s+)?(?:hypotenuse|side|segment)|(?:hypotenuse|side|segment)(?:'s|’s)\s+area)\b/i.test(raw)) {
    return { code: 'geometry_segment_as_area' };
  }
  if (/(?:\b(?:point|vertex)\s+[A-Z]{2,3}\b|\b[A-Z]{2,3}\s+(?:point|vertex)\b)/.test(raw)) {
    return { code: 'geometry_segment_as_point' };
  }
  return null;
}

const TUTOR_AFFIRMATION_RE = new RegExp(
  `${POSITIVE_ACKNOWLEDGEMENT_RE.source}|\\b(?:indeed|you(?:'ve| have)?\\s+(?:correctly\\s+)?(?:got|found|computed|calculated|recalculated|verified|confirmed|identified|set\\s+up|written|used)|very\\s+close)\\b`,
  'i',
);

function traceTutorGuardDecision(owner, details) {
  if (process.env.MAESTRO_TRACE_TUTOR_GUARD !== 'true') return;
  // Opt-in, synthetic-development diagnostics only. Keep the trace to IDs and
  // decision inputs; never log student text, prompts, credentials, or replies.
  console.info(`MAESTRO_TUTOR_GUARD_TRACE ${JSON.stringify({ owner, ...details })}`);
}

function tutorPraisesWrongActiveNumericAttempt(text, cart, activeStepId, studentMessage, locale, session) {
  const taskAttempt = sourceSubtaskAttempt(cart, session, activeStepId, studentMessage, locale);
  if (['partial', 'complete'].includes(taskAttempt?.level)) return null;
  const taskConceptId = taskAttempt?.conceptId || activeStepId;
  // An unverified tutor task does not own separately stated work that the graph
  // has already verified on another declared concept. Keep the session-state
  // requirement: a phrase match elsewhere in the cartridge is not authority,
  // and the unverified task's own answer remains ineligible for judgment.
  const messageHasAdoptedMisconception = taskAttempt?.independentMessage
    && Object.values(cart?.concepts || {}).some(concept => (
      Object.entries(concept?.misconceptions || {}).some(([wrongKey, correction]) => (
        adoptedMisconceptionTrigger(studentMessage, wrongKey, correction, locale, concept)
      ))
    ));
  const independentlyAnswered = taskAttempt?.independentMessage
    && !messageHasAdoptedMisconception
    && Object.entries(cart?.concepts || {}).some(([conceptId, concept]) => (
      conceptId !== taskConceptId
      && conceptIsLit(session, conceptId)
      && conceptHasEvidence(concept, taskAttempt.independentMessage, locale, { cart, conceptId })
    ));
  if (taskAttempt?.kind === 'unverified_task') {
    if (independentlyAnswered) return null;
    const judgesAnswer = TUTOR_AFFIRMATION_RE.test(String(text))
      || /\b(?:your (?:answer|result|calculation) (?:is|was) (?:wrong|incorrect)|that(?:'s| is) (?:wrong|incorrect)|ta (?:réponse|valeur) est (?:fausse|incorrecte)|ce n'est pas correct)\b/iu.test(String(text));
    return judgesAnswer ? { code: 'unverified_task_answer_judgment', concept_id: activeStepId } : null;
  }
  const concept = cart?.concepts?.[activeStepId];
  const numericMismatch = !taskAttempt && concept
    ? findNumericMismatchFeedback(concept, studentMessage, locale, { cart, targetId: activeStepId })
    : null;
  if (!concept || (!taskAttempt && !numericMismatch)) {
    return null;
  }
  const raw = String(text || '');
  const praisesAttempt = TUTOR_AFFIRMATION_RE.test(raw);
  if (praisesAttempt) {
    traceTutorGuardDecision('active_numeric_attempt_praise', {
      active_step_id: activeStepId,
      task_attempt: taskAttempt ? {
        kind: taskAttempt.kind || null,
        concept_id: taskAttempt.conceptId || null,
        scope: taskAttempt.scope || null,
        level: taskAttempt.level || null,
        independent_message_present: Boolean(taskAttempt.independentMessage),
      } : null,
      mismatch_feedback_present: Boolean(numericMismatch),
      independently_answered: Boolean(independentlyAnswered),
    });
    return { code: 'wrong_numeric_attempt_praise', concept_id: activeStepId };
  }
  return null;
}

function tutorInventsContiguousNumericRange(text, cart, locale) {
  const source = pick(cart?.problem_text, locale).value || pick(cart?.problem_text, DEFAULT_LOCALE).value || '';
  const sourceIntegers = new Set(extractNumericValues(source).filter(Number.isInteger));
  const raw = String(text || '');
  const pattern = /\bnumbers?\s+from\s+(\d+)\s+(?:to|through)\s+(\d+)(?:\s*,?\s*inclusive)?\b/gi;
  for (const match of raw.matchAll(pattern)) {
    const first = Number(match[1]);
    const last = Number(match[2]);
    if (!Number.isInteger(first) || !Number.isInteger(last) || last <= first || last - first > 100) continue;
    for (let value = first; value <= last; value += 1) {
      if (!sourceIntegers.has(value)) {
        return { code: 'unsupported_contiguous_numeric_range', missing_value: value };
      }
    }
  }
  return null;
}

/** A frequency representation may reorganize source values, not silently lose
 * them. Abstain without an unambiguous authored additive collection. Explicit
 * partial teaching remains legal and never requires the learner's final sum. */
function tutorMisrepresentsRemainder(text, cart, session, activeStepId, studentMessage, locale) {
  const raw = String(text || '').replace(/\*\*/g, '');
  const claims = explicitValueLists(raw).filter(claim => claim.remainder && !numericValueNegatedNear(raw, claim.index));
  if (!claims.length) return null;
  const projection = verifiedAdditiveRemainder(cart, session, activeStepId, studentMessage, locale);
  if (!projection) return { code: 'unverified_source_remainder', concept_id: activeStepId };
  for (const claim of claims) {
    const remaining = [...projection.remaining];
    for (const value of claim.values) {
      const index = remaining.indexOf(value);
      if (index < 0) return { code: 'incorrect_source_grouping', concept_id: activeStepId, value };
      remaining.splice(index, 1);
    }
    if (remaining.length) return { code: 'incomplete_source_grouping', concept_id: activeStepId, missing_values: remaining };
  }
  return null;
}

function tutorMisrepresentsSourceGrouping(text, cart, session, activeStepId, locale) {
  const raw = String(text || '').replace(/\*\*/g, '');
  const claims = sourceFrequencyClaims(raw).filter(claim => !numericValueNegatedNear(raw, claim.index));
  if (!claims.length) return null;
  const terms = authoredAdditiveTerms(cart, session, activeStepId, locale);
  if (!terms) return null;
  const source = new Map();
  for (const value of terms) source.set(value, (source.get(value) || 0) + 1);
  const represented = new Map();
  const partial = /\b(?:start|begin|focus|work)\s+(?:with|by|on)|\b(?:only|just)\s+(?:this|that|these|those|one|two|three|four)\s+(?:group|value)|\b(?:commençons|commencer)\s+par|\b(?:ce|ces)\s+groupes?\s+seulement/iu.test(raw);
  for (const { value, count } of claims) {
    const combined = (represented.get(value) || 0) + count;
    if (!Number.isSafeInteger(count) || count < 1 || !source.has(value)
      || combined > source.get(value) || (!partial && count !== source.get(value))) {
      return { code: 'incorrect_source_grouping', concept_id: activeStepId, value, count };
    }
    represented.set(value, combined);
  }
  const questions = raw.split(/\r?\n/).flatMap(line => line.match(/[^.!?。！？]*[?？]/gu) || []);
  const aggregate = questions.some(question => (
    /\b(?:add|sum|total|combine|addition|somme|total|réun|donn)/iu.test(question)
    && /\b(?:these|those|groups?|ces|groupes?)\b/iu.test(question)
  ));
  const explicitTask = bindSourceSubtask(cart, session, activeStepId, raw, locale);
  if (aggregate && !partial && explicitTask?.scope !== 'source_subtask') {
    const missing = [...source].flatMap(([value, count]) => (
      Array.from({ length: count - (represented.get(value) || 0) }, () => value)
    ));
    if (missing.length) return { code: 'incomplete_source_grouping', concept_id: activeStepId, missing_values: missing };
  }
  return null;
}

const INVERSE_SINE_RATIO_RE = /\b(?:sin\s*[\^⁻−]?\s*[-−]?1|arcsin|arc\s*sin|inverse\s+sine)\s*[\(\[]?\s*([+-]?(?:\d+[.,]\d+|\d+|\.\d+))\s*°?\s*[\)\]]?/gi;

const DEGREE_VALUE_RE = /\b([+-]?(?:\d{1,3}(?:[.,]\d+)?))\s*°|\b([+-]?(?:\d{1,3}(?:[.,]\d+)?))\s+degrees?\b/gi;
const OPTION_AFFIRMATION_PATTERNS = [
  /\b(?:correct|right)\s+(?:answer|option|choice)?\s*(?:is|:)?\s*([A-D])\b/gi,
  /\b(?:answer|option|choice)\s*([A-D])\s*(?:is|:)?\s*(?:correct|right)\b/gi,
  /\b(?:matches|match|fits|corresponds\s+to|equivalent\s+to|same\s+as)\s+(?:the\s+)?(?:answer|option|choice)?\s*([A-D])\b/gi,
  /\b(?:answer|option|choice)\s*([A-D])\b[^.!?]{0,60}\b(?:matches|fits|equivalent|valid)\b/gi,
  /\b(?:indeed|yes|yep)\b[^.!?]{0,40}\b(?:answer|option|choice)\s*([A-D])\b/gi,
  /\b(?:it'?s|it\s+is)\s+(?:answer|option|choice)?\s*([A-D])\b/gi,
];

function parseLocalizedFloat(raw) {
  const normalized = String(raw || '').replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function conceptIsLit(session, conceptId) {
  return session?.conceptStates?.[conceptId] === 'LIT';
}

function conceptIsBlockedOrUnlit(session, conceptId) {
  const state = session?.conceptStates?.[conceptId];
  return state === 'BLOCKED' || state === 'UNLIT';
}

function sessionHasUnlitConcept(session) {
  const states = Object.values(session?.conceptStates || {});
  if (states.length > 0) return states.some((state) => state !== 'LIT');
  const lit = Number(session?.litCount);
  const total = Number(session?.totalConcepts);
  return Number.isFinite(lit) && Number.isFinite(total) && lit < total;
}

const PREMASTERY_COMPLETION_CLAIM_RE = [
  /\bcompleted the (?:comparison|problem|question|task)\b/i,
  /\bwe(?:'ve| have)\s+(?:compared|finished|completed)\b[^.!?]{0,100}\b(?:move on|another|new|next problem|questions?)\b/i,
  /\b(?:would you like|want)\s+to\s+move\s+on\b/i,
  /\bmove on to (?:another|the next|a new)\b/i,
  /\bstart fresh\b/i,
  /\b(?:new|next) problem\b/i,
  /\bhere'?s your next problem\b/i,
];

function negatesPremasteryCompletion(text) {
  return /\b(?:not|no|don'?t|do not|isn'?t|aren'?t)\b[^.!?]{0,60}\b(?:done|complete|completed|finished|move on|new problem|next problem|start fresh)\b/i
    .test(String(text || ''));
}

function tutorPrematurelyMovesOn(text, session) {
  if (!sessionHasUnlitConcept(session)) return null;
  const raw = String(text || '');
  if (negatesPremasteryCompletion(raw)) return null;
  if (!PREMASTERY_COMPLETION_CLAIM_RE.some((pattern) => pattern.test(raw))) return null;
  return { code: 'premature_completion_boundary' };
}

function answerConceptEntry(cart) {
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    if (/answer|choice|option/i.test(conceptId) && node?.validation_pattern) {
      return [conceptId, node];
    }
  }
  return null;
}

function correctMcLetters(cart, locale = DEFAULT_LOCALE) {
  const entry = answerConceptEntry(cart);
  if (!entry) return [];
  const [, node] = entry;
  const letters = new Set();
  const pattern = String(node.validation_pattern || '');
  const classMatch = pattern.match(/\[([A-D])([a-d])\]/);
  if (classMatch) letters.add(classMatch[1].toUpperCase());
  for (const kw of [
    ...pickArray(node.evidence_keywords, locale).value,
    ...pickArray(node.evidence_keywords, 'en').value,
  ]) {
    const text = String(kw || '');
    const match = text.match(/\b(?:answer|option|choice)\s+(?:is\s+)?([A-D])\b/i)
      || text.match(/\b([A-D])\s+(?:is|fits|matches)\b/i);
    if (match) letters.add(match[1].toUpperCase());
  }
  return [...letters];
}

function optionNegatedNear(text, index) {
  const raw = String(text || '');
  const before = raw.slice(Math.max(0, index - 50), index).toLowerCase();
  const after = raw.slice(index, Math.min(raw.length, index + 80)).toLowerCase();
  return /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error|inverts|inverse|changes?)\b/.test(before)
    || /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error|inverts|inverse|changes?)\b/.test(after);
}

function affirmedMcOptionLetters(text) {
  const raw = String(text || '');
  const letters = [];
  for (const pattern of OPTION_AFFIRMATION_PATTERNS) {
    const re = new RegExp(pattern.source, 'gi');
    let match;
    while ((match = re.exec(raw)) !== null) {
      const letter = String(match[1] || '').toUpperCase();
      if (!/[A-D]/.test(letter)) continue;
      // Without an option noun, lowercase “a” followed by a word is an
      // indefinite article ("it is a division"), not answer choice A.
      if (match[1] === 'a' && !/\b(?:answer|option|choice)\b/i.test(match[0])
        && /^\s+[\p{L}]/u.test(raw.slice(match.index + match[0].length))) continue;
      if (optionNegatedNear(raw, match.index)) continue;
      letters.push({ letter, index: match.index });
    }
  }
  return letters;
}

function isNeutralMcOptionListing(text) {
  const raw = String(text || '');
  const listsAllOptions = ['A', 'B', 'C', 'D'].every((letter) => (
    new RegExp(`\\b${letter}\\s*[).:]`, 'i').test(raw)
  ));
  if (!listsAllOptions) return false;
  if (affirmedMcOptionLetters(raw).length > 0) return false;
  return /\b(?:which|compare|match|matches|choose|select)\b/i.test(raw);
}

function tutorPromptsAnswerChoicesPrematurely(text, cart, activeStepId, session) {
  const entry = answerConceptEntry(cart);
  if (!entry) return null;
  const [answerId] = entry;
  if (activeStepId === answerId || conceptIsLit(session, answerId)) return null;
  const raw = String(text || '');
  if (/tests?_?options|checks?_?options|option_?testing/i.test(String(activeStepId || ''))) return null;
  const questionClauses = raw.match(/[^.!?。！？]*[?？]/g) || [];
  const asksChoiceTask = questionClauses.some((clause) => (
    /\b(?:answer choices?|options?|choices?)\b/i.test(clause)
    && /\b(?:which|compare|match|matches|matching|choose|select|look at|equivalent)\b/i.test(clause)
  ));
  const asksWhichOne = /\bwhich\s+(?:answer|option|choice)\b/i.test(raw)
    || (
      /\bwhich\s+one\b/i.test(raw)
      && /\b(?:answer|option|choice|choices?|[A-D]\s*[).:])\b/i.test(raw)
    );
  if (!asksChoiceTask && !asksWhichOne) return null;
  return {
    code: 'premature_answer_choice_prompt',
    concept_id: answerId,
  };
}

function promptBoundaryTermsRegex(terms) {
  const sources = uniqueStrings(terms).map((term) => (
    `(?<![\\p{L}\\p{N}_])${escapeRegExp(term).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}_])`
  ));
  return sources.length > 0 ? new RegExp(`(?:${sources.join('|')})`, 'iu') : null;
}

function futureConceptEntityTerms(cart, activeStepId, session) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const activeIndex = order.indexOf(activeStepId);
  if (activeIndex < 0) return [];
  const activeTerms = new Set(String(activeStepId).split(/[^A-Za-z0-9]+/).filter(term => /^[A-Z][A-Z0-9]{1,}$/.test(term)));
  return uniqueStrings(order.slice(activeIndex + 1)
    .filter(conceptId => !conceptIsLit(session, conceptId))
    .flatMap(conceptId => String(conceptId).split(/[^A-Za-z0-9]+/))
    .filter(term => /^[A-Z][A-Z0-9]{1,}$/.test(term) && !activeTerms.has(term)));
}

function negatesPromptBoundary(text, termsRegex) {
  const raw = String(text || '');
  const source = termsRegex.source;
  return new RegExp(`\\b(?:not|don'?t|do\\s+not|before|instead\\s+of|rather\\s+than|pas|avant|au\\s+lieu\\s+de)\\b[^.!?]{0,90}${source}`, 'iu').test(raw)
    || new RegExp(`${source}[^.!?]{0,90}\\b(?:later|after|not\\s+yet|not\\s+now|plus\\s+tard|après|pas\\s+encore|pas\\s+maintenant)\\b`, 'iu').test(raw);
}

const ARITHMETIC_ACTIONS = {
  '+': /\b(?:add(?:s|ing|ition)?|plus|count\s+on|additionn(?:e|er|ons|ez)|addition|ajout(?:e|er|ons|ez))\b/iu,
  '-': /\b(?:subtract(?:s|ing|ion)?|minus|remov(?:e|es|ing)|take\s+away|soustrai(?:s|t|re)|soustray(?:ons|ez)|soustraction|moins|retir(?:e|er|ons|ez)|enl[eè]v(?:e|er|ons|ez))\b/iu,
  '*': /\b(?:multipl(?:y|ies|ying|ication)|times|multipl(?:ie|ier|ions|iez))\b/iu,
  '/': /\b(?:divid(?:e|es|ing)|division|divis(?:e|er|ons|ez)|partag(?:e|er|eons|ez))\b/iu,
};

function operationMentioned(text, operation) {
  const normalize = value => normalizeUnicode(String(value || '')).replace(/,(?=\d)/g, '.').replace(/\*\*/g, '');
  const tokens = normalize(operation).match(/\d+(?:\.\d+)?|[()+*/-]/g) || [];
  if (!tokens.length) return false;
  const source = tokens.map(escapeRegExp).join('\\s*');
  return new RegExp(`(?<![\\p{L}\\p{N}_.])${source}(?![\\p{L}\\p{N}_]|[.,]\\d)`, 'iu').test(normalize(text));
}

function supportsSelectedOperation(text, operation, studentMessage, studentMove) {
  if (operationMentioned(text, operation)) return true;
  const canonical = normalizeUnicode(operation).replace(/,(?=\d)/g, '.');
  const operators = [...new Set(canonical.match(/[+*/-]/g) || [])];
  // Verbal grounding is deliberately limited to one arithmetic action. A
  // compound expression needs its actual source expression, not guessed intent.
  if (operators.length !== 1) return false;
  const action = ARITHMETIC_ACTIONS[operators[0]];
  if (!action) return false;
  const requestedExpression = studentMove?.meta?.explanation_request
    && operationMentioned(studentMessage, operation);
  const operands = canonical.match(/\d+(?:\.\d+)?/g) || [];
  return String(text || '').split(/[!?;。！？\n]+|(?<!\d)\.|\.(?!\d)/u).some(clause => {
    if (!action.test(clause) || negatesPromptBoundary(clause, action)) return false;
    // An explicit notation question may be answered by explaining its operator.
    // Otherwise tie the verbal action to at least one selected source operand.
    return requestedExpression || operands.some(operand => operationMentioned(clause, operand));
  });
}

function requestedAuthoredExplanation(text, cart, studentMessage, locale) {
  const topic = directClarificationTopic(cart, studentMessage, locale);
  const explanation = topic && pick(cart.conversation_anchors.clarification_responses[topic], locale).value;
  if (!explanation) return null;
  const source = escapeRegExp(String(explanation).trim().replace(/[?？]+\s*$/u, '.')).replace(/\s+/g, '\\s+');
  const match = new RegExp(source, 'iu').exec(text);
  // Exempt only the requested authored explanation, never an extra goal claim.
  if (!match) return null;
  const comparable = value => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const completeReply = [false, true].some(frustrated => comparable(text)
    === comparable(findDirectClarificationReply(cart, studentMessage, locale, { frustrated })?.reply));
  return { remaining: text.slice(0, match.index) + text.slice(match.index + match[0].length), completeReply };
}

function relevantAuthoredClarificationTopics(cart, context, locale) {
  // Keep this relevance rule aligned with tutor-prompt's authored-context
  // selection: a declaration is available only when its topic occurs in the
  // learner/active-step/formula context. Presence elsewhere in the cartridge
  // must not authorize a detour.
  const normalizedContext = normalizeUnicode(String(context || '').replace(/_/g, ' '));
  return Object.entries(cart?.conversation_anchors?.clarification_responses || {})
    .flatMap(([topic, explanation]) => {
      if (!pick(explanation, locale).value) return [];
      const sources = [normalizeUnicode(topic.replace(/_/g, ' '))];
      const localized = normalizeUnicode(String(pick(explanation, locale).value || '').trim());
      // Localized declarations conventionally introduce their subject before
      // “is/means” (or “est/signifie”). Use that authored subject so an English
      // schema key does not prevent a French teaching move.
      const subject = locale === 'fr'
        ? /^(?:(?:le|la|les)\s+|l['’])?(.{1,48}?)\s+(?:est|sont|signifie|mesure)\b/iu.exec(localized)?.[1]
        : /^(?:the\s+|a\s+|an\s+)?(.{1,48}?)\s+(?:is|are|means|measures)\b/iu.exec(localized)?.[1];
      if (subject) sources.push(subject.trim());
      const declaredSources = [...new Set(sources.filter(Boolean))]
        .map(value => escapeRegExp(value).replace(/\s+/g, '\\s+'));
      const relevant = declaredSources.some(source => (
        new RegExp(`(?<![\\p{L}\\p{N}_])${source}(?![\\p{L}\\p{N}_])`, 'iu').test(normalizedContext)
      ));
      return relevant ? declaredSources : [];
    });
}

function authoredMethodTeachingRemainder(text, topicSources, locale) {
  const raw = normalizeUnicode(String(text || '').replace(/\*+/g, '').trim().replace(/[.!?。！？]+$/u, ''));
  if (!raw || /[=≈]|\d/u.test(raw)) return null;
  for (const source of topicSources) {
    const topic = `(?:the\\s+|a\\s+|an\\s+|l['’]|le\\s+|la\\s+|les\\s+|une?\\s+)?${source}`;
    // Definition/meaning is the same authorized teaching category as method
    // recall. Accept a closed semantic request, never a result or extra task.
    const definition = locale === 'fr'
      ? new RegExp(`^(?:(?:te\\s+souviens-tu\\s+de|quelle\\s+est)\\s+la\\s+définition\\s+de\\s+${topic}|(?:sais-tu\\s+comment|comment)\\s+${topic}\\s+est\\s+défini(?:e)?)$`, 'iu')
      : new RegExp(`^(?:do\\s+you\\s+(?:remember|recall|know)\\s+)?what\\s+(?:${topic}\\s+is\\s+defined\\s+as|is\\s+(?:the\\s+)?definition\\s+of\\s+${topic})$`, 'iu');
    if (definition.test(raw)) return { remainder: '', kind: 'method', topic: source };
    // A relevant method clause may follow conversational framing. Remove only
    // that request; keep surrounding tasks under the ordinary boundary scan.
    const methodStart = locale === 'fr'
      ? '(?:te\\s+souviens-tu\\s+comment|sais-tu\\s+comment|(?:peux|pourrais)-tu\\s+(?:(?:expliquer|décrire)\\s+)?comment)\\s+(?:trouver|calculer|déterminer)'
      : '(?:do\\s+you\\s+(?:remember|recall|know)\\s+how\\s+to|(?:can|could)\\s+you\\s+(?:(?:explain|describe|think\\s+about)\\s+)?how\\s+to|how\\s+(?:do|can|would|should)\\s+you)\\s+(?:find|calculate|compute|determine)';
    const methodQuestion = new RegExp(`\\b${methodStart}\\s+${topic}(?![\\p{L}\\p{N}_])(.*)$`, 'iu').exec(raw);
    if (methodQuestion) {
      const referent = methodQuestion[1].trim();
      const object = locale === 'fr' ? /^(?:de|pour)\s+(?:ce|cet|cette|ces|le|la|les)\s+[\p{L}\s-]+$/iu
        : /^(?:of|for|from)\s+(?:this|the|these|those)\s+[\p{L}\s-]+$/iu;
      if (!referent || (object.test(referent)
        && !/\b(?:and|then|but|what|which|how|find|calculate|compute|determine|give|show|write|et|puis|mais|quel|quelle|comment|trouver|calculer|donner|écrire)\b/iu.test(referent))) {
        const prefix = raw.slice(0, methodQuestion.index).trim();
        const prefixQuestion = /^(?:what|which|how|quel|quelle|combien|comment)\b/iu.test(prefix) ? '?' : '';
        return { remainder: [prefix && `${prefix}${prefixQuestion}`, referent && `${referent}?`].filter(Boolean).join('; '), kind: 'method', topic: source };
      }
    }
    // A closed introduction can name the relevant learning goal while the
    // learner's actual task remains a grounded prerequisite. Permission is
    // conditional on that current task below, not on this phrase alone.
    // A nominal operation still names this declared topic. Share the same
    // closed object with transitions; neither spelling authorizes a result
    // request, unrelated goal or extra task (checked by the caller).
    const goalObject = locale === 'fr'
      ? `(?:le\\s+calcul\\s+de\\s+)?${topic}`
      : `(?:(?:calculating|finding|computing|determining)\\s+)?${topic}`;
    const purpose = locale === 'fr'
      ? new RegExp(`^(?:maintenant[,\\s]+)?(?:réfléchissons|pensons)\\s+à\\s+${topic}$`, 'iu').test(raw)
        || new RegExp(`^(?:maintenant[,\\s]+)?(?:nous\\s+allons|on\\s+va)\\s+(?:réfléchir|penser)\\s+à\\s+${topic}$`, 'iu').test(raw)
        || new RegExp(`^(?:maintenant[,\\s]+)?(?:travaillons|(?:nous\\s+allons|on\\s+va)\\s+travailler)\\s+sur\\s+${goalObject}$`, 'iu').test(raw)
      : new RegExp(`^(?:now[,\\s]+)?let(?:['’]s|\\s+us)\\s+(?:think\\s+about|consider|discuss|work\\s+on|focus\\s+on)\\s+${goalObject}$`, 'iu').test(raw);
    // A closed transition names what the current task serves; it need not
    // include a scripted "to do that" sentence. The caller still requires a
    // focused current question or matching authored method and scans extras.
    const transition = locale === 'fr'
      ? new RegExp(`^(?:maintenant[,\\s]+)?(?:passons|(?:nous\\s+allons|on\\s+va)\\s+passer)\\s+à\\s+${goalObject}$`, 'iu').test(raw)
      : new RegExp(`^(?:now[,\\s]+)?let(?:['’]s|\\s+us)\\s+(?:move|go)\\s+on\\s+to\\s+${goalObject}$`, 'iu').test(raw);
    if (purpose || transition) return { remainder: '', kind: 'purpose', topic: source };
    if (isCollectiveTaskDirective(raw, locale)) {
      // The method marker, not the introductory verb, identifies the framing.
      // Keep surrounding clauses visible so a preceding or following task
      // cannot be hidden by "let us discuss how to ...".
      const method = new RegExp(`\\b(?:how\\s+to\\s+(?:find|calculate|compute|determine)|comment\\s+(?:trouver|calculer|déterminer))\\s+${topic}(?![\\p{L}\\p{N}_])`, 'iu').exec(raw);
      if (method) return { remainder: raw.slice(0, method.index) + raw.slice(method.index + method[0].length), kind: 'method', topic: source };
    }
    if (locale === 'fr') {
      if (new RegExp(`^(?:te\\s+souviens-tu\\s+comment|sais-tu\\s+comment|peux-tu\\s+(?:expliquer\\s+)?comment)\\s+(?:trouver|calculer|déterminer)\\s+${topic}$`, 'iu').test(raw)
        || new RegExp(`^comment\\s+(?:trouve-t-on|calcule-t-on|détermine-t-on)\\s+${topic}$`, 'iu').test(raw)
        || new RegExp(`^(?:que\\s+signifie|qu['’]est-ce\\s+que)\\s+${topic}$`, 'iu').test(raw)) return { remainder: '', kind: 'method', topic: source };
      const body = new RegExp(`^${topic}\\s+(?:se\\s+)?(?:trouve|calcule|détermine)\\s+(?:en|par)\\s+(.+)$`, 'iu').exec(raw)?.[1];
      if (body) return { remainder: body, kind: 'method', topic: source };
      continue;
    }
    if (new RegExp(`^how\\s+(?:is|are)\\s+${topic}\\s+(?:found|calculated|computed|determined)$`, 'iu').test(raw)
      || new RegExp(`^what\\s+does\\s+${topic}\\s+mean$`, 'iu').test(raw)) return { remainder: '', kind: 'method', topic: source };
    const body = new RegExp(`^${topic}\\s+(?:is|can\\s+be)\\s+(?:found|calculated|computed|determined)\\s+by\\s+(.+)$`, 'iu').exec(raw)?.[1];
    if (body) return { remainder: body, kind: 'method', topic: source };
  }
  return null;
}

function promptBoundaryScanSegments(text, activeStepId, locale) {
  const activeLabel = humanizeConceptId(activeStepId, locale);
  const labelRegex = activeLabel
    ? new RegExp(escapeRegExp(activeLabel).replace(/\s+/g, '\\s+'), 'giu')
    : null;
  return String(text || '').split(/\r?\n|:/)
    .flatMap(line => line.match(/[^.!?。！？]+[.!?。！？]?/gu) || [])
    .map(segment => (labelRegex ? segment.replace(labelRegex, ' ') : segment))
    .map(segment => segment.trim())
    .filter(Boolean);
}

function isClosedMethodFollowup(text, locale) {
  const raw = normalizeUnicode(String(text || '')).trim().replace(/[?？]$/, '').trim();
  return locale === 'fr'
    ? /^(?:quelle (?:est|serait) la (?:première|prochaine) étape|par quoi commencerais-tu)$/iu.test(raw)
    : /^(?:what(?:['’]s| is) (?:the|your) (?:first|next) step(?: (?:you would|would you|you could|could you|you will|will you) take)?|what would you do first)$/iu.test(raw);
}

function isCollectiveTaskDirective(text, locale) {
  // The collective construction announces a task regardless of the chosen
  // verb ("let us examine/consider/think about ..."). Topic authority still
  // comes from the cartridge, not a list of forbidden teaching phrases.
  if (/\blet(?:['’]s|\s+us)\b/iu.test(text)) return true;
  // A modal instruction also assigns work independently of its verb: "we
  // need to check ..." and "you should inspect ..." are not neutral mentions.
  // The ordinary negation/defer and authored-method checks still apply.
  if (/\b(?:we|you)\s+(?:(?:need|have|ought)\s+to|must|should|will|can)\s+\p{L}+/iu.test(text)) return true;
  if (locale !== 'fr') return false;
  // The same explicit collective orientation admitted for a relevant topic
  // must remain a task directive when it names an unrelated blocked topic.
  if (/\b(?:travaillons\s+sur|passons\s+à)\s+/iu.test(text)) return true;
  // Explicit collective auxiliaries plus an infinitive avoid mistaking every
  // French plural noun ending in -ons for an imperative.
  return /\b(?:nous\s+(?:allons|devons|pouvons)|vous\s+(?:allez|devez|pouvez)|tu\s+(?:vas|dois|peux)|on\s+(?:va|doit|peut)|allons)\s+\p{L}+(?:er|ir|re)\b/iu.test(text);
}

function isTeachingTaskSegment(segment, locale) {
  return /[?？]/.test(segment) || isCollectiveTaskDirective(segment, locale)
    || /\b(?:find|calculate|compute|determine|identify|start|focus|trouver|calculer|déterminer)\b/iu.test(segment)
    || /^(?:(?:now|then|maintenant|ensuite)[, ]+)?(?:divide|divise|divisez|divisons)\b/iu.test(segment.trim());
}

function linkedPrerequisiteGoal(segment, next, topics, requiredGroups, locale) {
  // An adjacent explicit dependency explains a goal; it does not assign its
  // result. Require the current-step prerequisite, a closed relevant goal,
  // and an independently focused question elsewhere in the same reply.
  const prerequisite = locale === 'fr'
    ? /^(?:pour cela|pour ce faire)[,\s]+(?:nous devons|on doit|il faut)\s+(.+)$/iu.exec(next)
    : /^(?:to do that|for that)[,\s]+(?:we (?:need|have) to|we must|first)\s+(.+)$/iu.exec(next);
  if (!prerequisite || !requiredGroups.some(group => promptBoundaryTermsRegex(group)?.test(prerequisite[1]))) return null;
  const raw = normalizeUnicode(segment).replace(/\*+/g, '').trim().replace(/[.!。！]+$/u, '');
  if (/[?？=≈\d]/u.test(raw)) return null;
  const introduction = locale === 'fr'
    ? '(?:maintenant[,\\s]+)?(?:nous\\s+allons|on\\s+va)\\s+(?:(?:passer|passons)\\s+à\\s+)?(?:calculer|trouver|déterminer)'
    : '(?:now[,\\s]+)?(?:let(?:[\u0027’]s|\\s+us)|we\\s+(?:will|can|should))\\s+(?:(?:move|go)\\s+on\\s+to\\s+)?(?:calculat(?:e|ing)|find(?:ing)?|comput(?:e|ing)|determin(?:e|ing))';
  return topics.find(topic => new RegExp(`^${introduction}\\s+(?:the\\s+|a\\s+|an\\s+|l['’]|le\\s+|la\\s+|les\\s+)?${topic}$`, 'iu').test(raw)) || null;
}

function tutorViolatesPromptBoundary(text, cart, activeStepId, session, locale = DEFAULT_LOCALE, enforceRequiredTerms = true, support = {}) {
  if (!activeStepId || conceptIsLit(session, activeStepId)) return null;
  const boundary = cart?.concepts?.[activeStepId]?.prompt_boundary;
  const requiredGroups = pickArray(boundary?.required_term_groups, locale).value || [];
  const termsRegex = promptBoundaryTermsRegex(pickArray(boundary?.blocked_terms, locale).value);
  const raw = String(text || '');
  const authoredExplanation = requestedAuthoredExplanation(raw, cart, support.studentMessage, locale);
  const activeConcept = cart?.concepts?.[activeStepId];
  const relevantClarifications = relevantAuthoredClarificationTopics(cart, [
    support.studentMessage,
    activeStepId,
    pick(activeConcept?.formula_explanation, locale).value,
  ].filter(Boolean).join('\n'), locale);
  const scanSegments = promptBoundaryScanSegments(authoredExplanation?.remaining ?? raw, activeStepId, locale);
  const analyzedSegments = scanSegments.map((segment) => {
    const teaching = authoredMethodTeachingRemainder(segment, relevantClarifications, locale);
    return { segment, methodRemainder: teaching?.remainder ?? null, methodKind: teaching?.kind ?? null, topic: teaching?.topic ?? null };
  });
  for (let index = 1; index < analyzedSegments.length; index++) {
    const current = analyzedSegments[index];
    const previous = analyzedSegments[index - 1];
    if (current.methodKind === null && previous.methodKind === 'method'
      && isClosedMethodFollowup(current.segment, locale)) {
      current.methodKind = 'method_followup';
      current.methodRemainder = '';
      current.topic = previous.topic;
    }
  }
  const hasFocusedCurrentTask = analyzedSegments.some(({ segment, methodKind }) => (
    methodKind === null && /[?？]/.test(segment) && (
      hasGroundedOperation(segment, cart, session, activeStepId, locale, support.studentMessage)
      || requiredGroups.some(group => promptBoundaryTermsRegex(group)?.test(segment))
    )
  ));
  if (hasFocusedCurrentTask) {
    for (let index = 0; index + 1 < analyzedSegments.length; index++) {
      const current = analyzedSegments[index];
      if (current.methodKind !== null) continue;
      const topic = linkedPrerequisiteGoal(current.segment, analyzedSegments[index + 1].segment,
        relevantClarifications, requiredGroups, locale);
      if (topic) Object.assign(current, { methodKind: 'purpose', methodRemainder: '', topic });
    }
  }
  const firstMethod = analyzedSegments.findIndex(({ methodKind }) => methodKind === 'method');
  const boundarySegments = analyzedSegments.flatMap(({ segment, methodRemainder, methodKind, topic }, index) => (
    methodKind === 'purpose' && !hasFocusedCurrentTask
      && !(analyzedSegments[index + 1]?.methodKind === 'method' && analyzedSegments[index + 1]?.topic === topic)
      ? [{ segment, strict: false }]
      : methodRemainder === null ? [{ segment, strict: firstMethod >= 0 && index > firstMethod }]
        : (methodRemainder ? [{ segment: methodRemainder, strict: true }] : [])
  ));
  if (termsRegex) {
    const violatingSegment = boundarySegments.find(({ segment, strict }) => {
      // In "what does ... mean?", the final mean is a verb, not a requested
      // statistic. Earlier noun uses remain visible ("what does the mean mean?").
      segment = segment.replace(/(\bwhat\s+(?:does|do)\b[^.!?]*\b)mean\b/iu, '$1');
      // A purpose clause can explain why the current work matters without
      // asking for the later result: "To find ..., first add ...". Keep the
      // actual task clause subject to the same downstream boundary.
      if (!/[?？]/.test(segment)) {
        const task = segment.replace(/\b(?:in order to|to|pour)\s+(?:find|calculate|compute|determine|trouver|calculer|déterminer)\b[^,;.!?]+[,;]\s*/gi, '');
        if (task !== segment && requiredGroups.some(group => promptBoundaryTermsRegex(group)?.test(task))) segment = task;
        // The same purpose may follow the current-step orientation: "include
        // every value to find the mean". Authority comes from a relevant
        // authored clarification topic, while the preceding clause must name
        // the current task. Remove only the purpose phrase so a following
        // "and then calculate ..." remains visible to the boundary scan.
        if (hasFocusedCurrentTask && relevantClarifications.length) {
          const purpose = new RegExp(
            `\\s+(?:in\\s+order\\s+to|to|pour)\\s+(?:find|calculate|compute|determine|trouver|calculer|déterminer)\\s+(?:(?:the|a|an|le|la|les|l['’]|une?)\\s+)?(?:${relevantClarifications.join('|')})(?![\\p{L}\\p{N}_])`,
            'iu',
          ).exec(segment);
          const orientation = purpose && segment.slice(0, purpose.index);
          if (orientation && requiredGroups.some(group => promptBoundaryTermsRegex(group)?.test(orientation))) {
            segment = orientation + segment.slice(purpose.index + purpose[0].length);
          }
        }
      }
      // A negation in one clause must not excuse a conflicting positive goal
      // in the next clause of the same sentence.
      return segment.split(/;|,\s*(?=(?:we|our|nous|notre|on)\b)|\b(?:but|mais)\b/iu).some(clause => {
        if (negatesPromptBoundary(clause, termsRegex)) return false;
        const mentionsBlockedTerm = termsRegex.test(clause);
        if (strict && mentionsBlockedTerm) {
          // A retained method prefix/body is not automatically safe because
          // its imperative or nominal action is absent from a verb list.
          // Permit only this closed declarative understanding context; other
          // blocked-topic clauses need explicit deferral or authored scope.
          const understanding = new RegExp(`^(?:now\\s+that\\s+you\\s+understand\\s+what\\s+(?:${termsRegex.source})\\s+means|maintenant\\s+que\\s+tu\\s+comprends\\s+ce\\s+que\\s+signifie\\s+(?:${termsRegex.source}))[,\\s]*$`, 'iu');
          if (!understanding.test(clause.trim().replace(/\*+/g, ''))) return true;
        }
        const promptsBlockedTerm = /[?？]/.test(clause)
          || isCollectiveTaskDirective(clause, locale)
          || /\b(?:find(?:s|ing)?|calculat(?:e|es|ing)|comput(?:e|es|ing)|work(?:ing)?\s+out|determin(?:e|es|ing)|identify(?:ing)?|area|next|relationship|start|focus|missing|cherch(?:e|ons|ez)|trouv(?:e|ons|ez)|calcul(?:e|ons|ez))\b/i.test(clause)
          || /\b(?:(?:our|the|this|current)\s+(?:goal|task|step)|(?:notre|le|cet)\s+(?:objectif|but)|(?:notre|cette)\s+étape)\s+(?:is|est|sera)\b/iu.test(clause);
        return mentionsBlockedTerm && promptsBlockedTerm;
      });
    });
    if (violatingSegment) {
      return { code: 'premature_downstream_prompt', concept_id: activeStepId };
    }
  }

  if (!enforceRequiredTerms) return null;
  if (authoredExplanation?.completeReply) return null;
  const unexemptedTask = analyzedSegments.some(({ segment, methodRemainder }) => (
    methodRemainder === null && isTeachingTaskSegment(segment, locale)
  ));
  if (analyzedSegments.some(({ methodKind }) => methodKind === 'method') && !unexemptedTask) return null;
  // Keep a confusing operation stable unless the learner requests a different
  // method/representation. This mirrors the prompt; the ordinary goal, math,
  // disclosure and repetition guards below still constrain the new task.
  const selectedOperation = support.needed && !support.studentMove?.meta?.strategy_request
    && support.attempt?.kind !== 'unverified_task'
    && evidenceRequiresNumeric(cart?.concepts?.[activeStepId])
    ? teachingOperation(cart, session, activeStepId, locale) : '';
  if (selectedOperation) {
    return supportsSelectedOperation(raw, selectedOperation, support.studentMessage, support.studentMove)
      ? null : { code: 'unfocused_active_step_prompt', concept_id: activeStepId };
  }

  // An authored operation supplies concrete focus even when it proves only part
  // of the goal. Downstream prohibitions above and evidence checks still apply.
  // This normal-turn vocabulary check does not infer an implicit standalone
  // task that never names an authored blocked topic; that semantic gap remains.
  if (/[?？]/.test(raw) && requiredGroups.length > 0
    && !hasGroundedOperation(raw, cart, session, activeStepId, locale, support.studentMessage)) {
    const operationGroups = requiredGroups.filter(group => group.some(term => /[÷/]|\sby\s|divis[ée]/i.test(term)));
    const unsupportedRequest = boundarySegments.some(({ segment }) => (
      isTeachingTaskSegment(segment, locale)
      && /\b(?:divid\w*|divis\w*)\b/i.test(segment) && /\d/.test(segment)
      && !hasGroundedOperation(segment, cart, session, activeStepId, locale, support.studentMessage)
      && !operationGroups.some(group => promptBoundaryTermsRegex(group)?.test(segment))
    ));
    if (operationGroups.length && unsupportedRequest) {
      return { code: 'unfocused_active_step_prompt', concept_id: activeStepId };
    }
    const namesCurrentSubgoal = requiredGroups.some(group => {
      const groupRegex = promptBoundaryTermsRegex(group);
      return groupRegex && groupRegex.test(raw);
    });
    const ownsRequestedQuantities = boundarySegments.some(({ segment }) => (
      resolveQuantityTaskSubject(cart, activeStepId, segment.trim(), locale)
    ));
    // Teaching can address one part of a compound goal. Requiring the full
    // conjunction here made valid questions fail and leaked matcher copy.
    // Mastery remains governed by the unchanged concept-evidence conjunction.
    if (!namesCurrentSubgoal && !ownsRequestedQuantities) {
      return { code: 'unfocused_active_step_prompt', concept_id: activeStepId };
    }
  }
  return null;
}

function tutorRepeatsAfterStudentComplaint(text, cart, activeStepId, session, studentMessage, locale) {
  const complaint = locale === 'fr'
    ? /\b(?:déjà demandé|tu répètes|même question|encore la même|continue de demander)\b/i
    : /\b(?:already asked|you repeated|same question|asked that already|keep asking|repeating yourself)\b/i;
  const requestsSupport = Boolean(String(studentMessage || '').trim())
    && studentMoveNeedsSupport(classifyStudentMove(studentMessage, locale));
  if (!complaint.test(String(studentMessage || '')) && !requestsSupport) return null;
  const currentQuestions = String(text || '').match(/[^.!?。！？]*[?？]/gu) || [];
  if (!currentQuestions.length) return null;
  const prior = (session?.history || []).filter(entry => entry.role === 'assistant').at(-1)?.content || '';
  const declaredVariables = [...new Set(evidenceValidationSpecs(cart?.concepts?.[activeStepId])
    .flatMap(spec => spec.variables || []))];
  const expressions = value => {
    const canonical = String(value || '').replace(/\*\*/g, '')
      .replace(/(\d)\s*(?:divided\s+by|divisé\s+par|by|par)\s*(\d)/gi, '$1/$2');
    // Parse complete expressions before normalization can turn exponent/variable
    // fragments into unrelated numeric arithmetic. This is request comparison,
    // never learner evidence or permission to bypass the mathematical guards.
    return algebraicEvidenceClaims(canonical, { variables: declaredVariables.length ? declaredVariables : ['x'] },
      { learnerCandidate: true })
      .filter(claim => claim.fingerprint && /[+*/^]|[^\s(]\s*-/.test(claim.text))
      .map(claim => ({ key: claim.fingerprint, numeric: !/[a-z_]/i.test(claim.text) }));
  };
  const previousRequestedMath = expressions((String(prior).match(/[^.!?。！？]*[?？]/gu) || []).join('\n'));
  const currentRequestedMath = expressions(currentQuestions.join('\n'));
  const explicitRequests = previousRequestedMath.length && currentRequestedMath.length;
  // Compare requested operations, not incidental reference formulas. Retain
  // full-turn support for imperative calculations followed by "what total?".
  const previousOperations = explicitRequests ? previousRequestedMath : expressions(prior);
  const currentOperations = explicitRequests ? currentRequestedMath : expressions(text);
  const previousMath = previousOperations.map(operation => operation.key);
  const currentMath = currentOperations.map(operation => operation.key);
  // A symbolic target may legitimately remain the same while the learner asks
  // what a term means. Only an explicit repetition complaint authorizes treating
  // symbolic identity as a repeated task; numeric-task handling stays unchanged.
  const repeatedMath = currentOperations.filter(operation => operation.numeric || complaint.test(String(studentMessage || '')))
    .map(operation => operation.key);
  const representations = ['number line', 'equal groups', 'equal shares', 'count on', 'split', 'table', 'means', 'represents', 'stands for', 'droite numérique', 'groupes égaux', 'signifie', 'représente'];
  const newRepresentation = representations.some(term => String(text).toLowerCase().includes(term) && !String(prior).toLowerCase().includes(term));
  // An arithmetic expression is not itself a changed teaching action when
  // it is the very calculation the learner just said they did not understand.
  if (!newRepresentation && repeatedMath.length && currentMath.every(expression => previousMath.includes(expression))) {
    return { code: 'repeated_ineffective_tutor_request', concept_id: activeStepId };
  }
  const changesRepresentation = /\b(?:first|second|third|one\s+(?:group|chunk|piece)|pair|table|diagram|list\s+separately|smaller\s+calculation|premier|deuxième|troisième|groupe|tableau|schéma|petit\s+calcul)\b/i.test(text)
    || currentMath.some(expression => !previousMath.includes(expression)) || newRepresentation;
  if (changesRepresentation) return null;

  const requiredGroups = pickArray(cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups, locale).value || [];
  const coversGroups = (question) => requiredGroups.length > 0 && requiredGroups.every(group => {
    const regex = promptBoundaryTermsRegex(group);
    return regex?.test(question);
  });
  const priorQuestions = (session?.history || [])
    .filter(entry => entry?.role === 'assistant')
    .flatMap(entry => String(entry.content || '').match(/[^.!?。！？]*[?？]/gu) || []);
  if (currentQuestions.some(coversGroups) && priorQuestions.some(coversGroups)) {
    return { code: 'repeated_ineffective_tutor_request', concept_id: activeStepId };
  }
  return null;
}

function tutorPromptsCancellationBeforeFactoring(text, activeStepId, session) {
  if (!/^factors?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const asksCancellation = /\b(?:cancel(?:s|ed|led|ing|ling)?|common\s+factors?|left\s+after\s+cancel|what(?:'s| is)\s+left)\b/i.test(raw);
  if (!asksCancellation) return null;
  return {
    code: 'premature_cancellation_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCompletedFactoring(text, cart, activeStepId, session) {
  if (!/^cancels?/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const prerequisites = (cart?.concepts?.[activeStepId]?.depends_on || []).filter(id => /^factors?/i.test(id));
  if (!prerequisites.length || !prerequisites.every(id => conceptIsLit(session, id))) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCancel = /\b(?:cancel(?:s|ed|led|ing|ling)?|common\s+factors?|matching\s+binomials?)\b/i.test(raw);
  const refactorPrompt = /\bfactor(?:ization|ed|ing)?\b/i.test(raw) && !asksCancel;
  if (refactorPrompt) {
    return {
      code: 'completed_factoring_prompt',
      concept_id: activeStepId,
    };
  }
  return null;
}

function tutorPromptsDownstreamRationalStep(text, cart, activeStepId, session) {
  const concept = cart?.concepts?.[activeStepId];
  if (concept?.rational_form_validation?.type !== 'factored_fraction') return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const promptsNextOperation = /\?|\b(?:now|next|let'?s|then)\b/i.test(raw);
  if (!promptsNextOperation) return null;
  const downstreamOperation = /\bA\s*(?:×|x|\*)\s*B\b|\bproduct\b|\bmultiply(?:ing)?\b|\bsolve(?:s|d|ing)?\b|\bequation\b|\banswer choices?\b|\boptions?\b/i.test(raw);
  if (!downstreamOperation) return null;
  return {
    code: 'premature_downstream_rational_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsDownstreamSimplificationStep(text, activeStepId, session) {
  const id = String(activeStepId || '').toLowerCase();
  if (!/^simplif/.test(id)) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  const promptsNextOperation = /\?|\b(?:now|next|let'?s|then)\b/i.test(raw);
  if (!promptsNextOperation) return null;
  const asksGlobalNext = /\bA\s*(?:×|x|\*)\s*B\b|\bproduct\b|\bmultiply(?:ing)?\b|\bsolve(?:s|d|ing)?\b|\bequation\b|\banswer choices?\b|\boptions?\b/i.test(raw);
  const asksNextPart = /(?:^|[^A-Z])B(?:[^A-Z]|$)|\bB'?s\b|\bdenominator in B\b|\bnumerator in B\b/i.test(raw)
    && /simplifies?_?a\b|simplifies a\b/i.test(id);
  if (!asksGlobalNext && !asksNextPart) return null;
  return {
    code: 'premature_downstream_simplification_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCosineLawFormulaChoice(text, activeStepId, session) {
  if (!/writes?_?cosine_?law|cosine_?law/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksChoice = /\b(?:which|what)\s+form\b[^?]{0,160}\b(?:minus|−|-)\b[^?]{0,80}\b(?:plus|\+)\b/i.test(raw)
    || /\b(?:minus|−|-)\s+or\s+(?:plus|\+)\b/i.test(raw)
    || /\b(?:plus|\+)\s+or\s+(?:minus|−|-)\b/i.test(raw)
    || /(?:[-−]\s*2bc[^?]{0,100}\bor\b[^?]{0,100}\+\s*2bc|\+\s*2bc[^?]{0,100}\bor\b[^?]{0,100}[-−]\s*2bc)/i.test(raw);
  if (!asksChoice) return null;
  return {
    code: 'cosine_law_formula_choice_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsCompletedCosineSetup(text, activeStepId, session) {
  if (!/^isolates?_?cos/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksCompletedSetup = /\b(?:which|what)\b[^?]{0,120}\b(?:side\s+length[^?]{0,80}(?:a\s*(?:²|\^2)|a-squared)|value\s+of\s+a\s*(?:²|\^2)|values?\s+of\s+a\s*(?:²|\^2)[^?]{0,80}b\s*(?:²|\^2)[^?]{0,80}c\s*(?:²|\^2)|values?\s+of\s+b[^?]{0,60}\bc|sides?\s+b[^?]{0,60}\bc)/i.test(raw);
  if (!asksCompletedSetup) return null;
  return {
    code: 'completed_cosine_setup_prompt',
    concept_id: activeStepId,
  };
}

function tutorPromptsInverseCosineMicroStep(text, activeStepId, session) {
  if (!/appl(?:y|ies)_?inverse_?cos|inverse_?cos/i.test(String(activeStepId || ''))) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  const raw = String(text || '');
  if (!/\?/.test(raw)) return null;
  const asksInverseAngle = /\b(?:inverse\s+cosine|cos\s*(?:\^-?1|⁻¹)|arccos)\b[^?]{0,120}\b(?:angle|a|bac|degrees?)\b/i.test(raw)
    || /\b(?:angle|a|bac)\b[^?]{0,120}\b(?:inverse\s+cosine|cos\s*(?:\^-?1|⁻¹)|arccos)\b/i.test(raw);
  if (asksInverseAngle) return null;
  const asksNumericSubpart = /\b(?:simplif(?:y|ied|ies)\s+(?:the\s+)?fraction|what\s+is\s+193\s*(?:\/|divided\s+by)\s*210|193\s+divided\s+by\s+210|decimal\s+(?:value|form)|round\s+0\.919)\b/i.test(raw);
  if (!asksNumericSubpart) return null;
  return {
    code: 'inverse_cosine_microstep_prompt',
    concept_id: activeStepId,
  };
}

function tutorStatesAuthoredMathResult(text, concept, cart, conceptId, locale) {
  const evidenceKeywords = Array.from(new Set([
    ...(pickArray(concept?.evidence_keywords, locale).value || []),
    ...(pickArray(concept?.evidence_keywords, 'en').value || []),
  ]));
  const hasCompleteExpressionShape = keyword => {
    const source = String(keyword || '');
    const compact = source
      .replace(/\b(?:sin|cos|tan|sqrt|arcsin|arccos)\b/giu, ' ')
      .replace(/\b[\p{L}]{3,}\b/gu, ' ');
    const variables = new Set((compact.match(/[a-z]/giu) || []).map(letter => letter.toLowerCase()));
    const relations = (source.match(/[=≈<>≤≥]/gu) || []).length;
    return variables.size >= 2
      || (variables.size === 1 && relations >= 2 && /\b(?:and|or)\b|∪/iu.test(source));
  };
  const matchesAuthoredMath = evidenceKeywords.some(keyword => (
    hasCompleteExpressionShape(keyword)
    && /[\d=≈^²³⁴⁵⁻/×÷*]/u.test(keyword)
    && keywordMatch(text, keyword)
  ));
  return matchesAuthoredMath && conceptHasEvidence(concept, text, locale, { cart, conceptId });
}

function tutorRevealsUnsubmittedCompleteSolution(text, cart, session, locale = DEFAULT_LOCALE) {
  if (!cart?.solution_routes || solutionCompletionContractError(cart)) return null;
  const accepted = acceptedSolutionCompletion(cart, session);
  const routes = cart.solution_routes.filter(route => route?.proof_contract === 'expanded_result_and_choice');
  for (const route of routes) {
    if (accepted?.route_id === route.id) continue;
    const requirement = route.evidence_requirements?.length === 1 ? route.evidence_requirements[0] : null;
    const problem = cart.problem_contract?.mathematical_problem;
    const relationships = route.relationships;
    if (requirement?.type !== 'expression_equivalence' || requirement.required_form !== 'expanded'
      || !Array.isArray(route.variables) || !route.variables.length || !problem
      || problem.source_expression !== route.source_expression
      || problem.expanded_result !== requirement.expected || problem.matching_choice_id !== cart.final_answer
      || !Array.isArray(relationships)) continue;
    const sourceResults = relationships.filter(item => item?.role === 'source_result');
    const choiceMatches = relationships.filter(item => item?.role === 'choice_match');
    if (sourceResults.length !== 1 || choiceMatches.length !== 1) continue;
    const sourceResult = sourceResults[0];
    const choiceMatch = choiceMatches[0];
    if (sourceResult.origin !== 'source_solution' || choiceMatch.origin !== 'source_solution'
      || !sourceResult.id || !choiceMatch.id || sourceResult.id === choiceMatch.id
      || sourceResult.input !== problem.source_expression || sourceResult.output !== problem.expanded_result
      || choiceMatch.input !== problem.expanded_result || choiceMatch.output !== problem.expanded_result) continue;
    const equivalent = (left, right) => {
      const verdict = evaluateExactPolynomialRelation(left, right, route.variables, { role:'source_fact', ownership:'unbound' });
      return verdict?.status === 'supported' && verdict?.relation === 'equivalent';
    };
    if (![problem.source_expression, problem.expanded_result, sourceResult.input, sourceResult.output,
      choiceMatch.input, choiceMatch.output].every(value => typeof value === 'string' && value.trim())
      || !equivalent(problem.source_expression, route.source_expression)
      || !equivalent(sourceResult.input, sourceResult.output)
      || !equivalent(choiceMatch.input, choiceMatch.output)) continue;

    const spec = { type:'expression_equivalence', expected:problem.expanded_result,
      variables:route.variables, required_form:'expanded' };
    const raw = String(text || '');
    // The existing candidate extractor omits negated clauses for learner
    // assessment. For disclosure, inspect the same visible math after removing
    // only those polarity markers; this grants no learner intent or credit.
    const disclosureSurface = raw.replace(/\b(?:not|never|pas|jamais)\b|n['’]est/giu, ' ');
    for (const mention of [raw, disclosureSurface]) {
      const candidates = algebraicEvidenceClaims(mention, spec, { learnerCandidate:true });
      for (const candidate of candidates) {
        const sides = candidate.text.split(/<=|>=|=|<|>/).map(value => value.trim()).filter(Boolean);
        for (const side of sides) {
          if (!expressionHasRequiredFormClaim(side, spec)) continue;
          const verdict = evaluateExactPolynomialRelation(side, problem.expanded_result, route.variables,
            { role:'tutor_mention', ownership:'unbound' });
          if (verdict?.status === 'supported' && verdict?.relation === 'equivalent') {
            return { code:'unsubmitted_complete_solution_result', route_id:route.id };
          }
        }
      }
    }
  }
  return null;
}

/** Typed comparison components declare scoped intermediate results. Stating
 * one validly discloses it unless the learner already verified that exact
 * declaration (task receipts/history) or supplied the value in the current
 * message; praise is not required for the disclosure to be premature. */
function tutorRevealsUnearnedTypedQuantity(text, concept, cart, activeStepId, session,
  studentMessage, locale) {
  if (!concept || concept.numeric_validation) return null;
  const specs = evidenceValidationSpecs(concept).filter(spec => spec?.type === 'quantity_comparison');
  if (!specs.length) return null;
  const clauses = assertionClauses(quantityAssertionText(String(text || '')));
  if (!clauses.length) return null;
  const ownedValues = extractNumericValues(String(studentMessage || ''));
  const components = scopedQuantityComponents(cart, session || { history: [] }, activeStepId,
    String(studentMessage || ''), locale);
  for (const spec of specs) {
    const proof = components.find(entry => entry.spec === spec);
    for (const [claimIndex, claim] of [spec.left, spec.right].entries()) {
      if (!Array.isArray(claim?.aliases) || !Number.isFinite(Number(claim?.expected))) continue;
      const statesClaim = clauses.some((clause) => {
        const assessed = assessQuantityClaim(clause, claim);
        return assessed.found && assessed.valid;
      });
      if (!statesClaim) continue;
      const tolerance = Number(claim.tolerance || 0);
      const learnerStatedValue = ownedValues.some(value =>
        Math.abs(Number(value) - Number(claim.expected)) <= tolerance);
      const learnerVerified = proof?.states?.[claimIndex] === 'verified';
      if (!learnerStatedValue && !learnerVerified) {
        return { code: 'blocked_active_step_answer_reveal', concept_id: activeStepId };
      }
    }
  }
  return null;
}

function tutorRevealsBlockedConceptEvidence(
  text,
  cart,
  activeStepId,
  session,
  studentMessage,
  locale = DEFAULT_LOCALE,
  rawText = text,
) {
  if (!activeStepId || isAnswerConceptId(activeStepId)) return null;
  const concept = cart?.concepts?.[activeStepId];
  if (!concept) return null;
  if (session && !conceptIsBlockedOrUnlit(session, activeStepId)) return null;
  // Typed quantity claims add scoped intermediate facts; they do not replace
  // the active-step answer-disclosure check for the node's final result.
  const statesNumericResult = tutorStatesActiveNumericResult(text, concept, locale)
    || statesExpectedNumericResult(text, concept, locale);
  const statesAuthoredMathResult = tutorStatesAuthoredMathResult(text, concept, cart, activeStepId, locale);
  const learnerAlreadyVerifiedThisResult = statesExpectedNumericResult(text, concept, locale)
    && numericResultAssertionStatus(studentMessage, concept, locale) === 'verified';
  const learnerAlreadyShowedAuthoredResult = statesAuthoredMathResult
    && conceptHasEvidence(concept, studentMessage, locale, { cart, conceptId: activeStepId });
  const authoredRecoveryScaffold = pick(concept.recovery_scaffold, locale).value;
  // Curated recovery scaffolds may intentionally state a usable intermediate
  // relationship and ask the learner to write/apply it. Preserve that authored
  // pedagogy; generated and formula-explanation replies still must not reveal an
  // unearned complete result.
  if (authoredRecoveryScaffold && String(rawText).includes(authoredRecoveryScaffold)) return null;
  // A verified alternative-route receipt can leave the canonical graph node
  // unlit. The tutor may acknowledge the exact result the learner just proved;
  // this does not light that node or license any different future result.
  if (learnerAlreadyVerifiedThisResult || learnerAlreadyShowedAuthoredResult) return null;
  const typedQuantityDisclosure = tutorRevealsUnearnedTypedQuantity(
    text, concept, cart, activeStepId, session, studentMessage, locale);
  // Disclosure of one result is already harmful; it need not satisfy every
  // conjunct that a learner must demonstrate to earn the complete concept.
  const statesCompleteResult = statesNumericResult || statesAuthoredMathResult;
  if (!statesCompleteResult && !typedQuantityDisclosure
    && !conceptHasEvidence(concept, text, locale, { cart, conceptId: activeStepId })) return null;
  if (
    !/^factors?/i.test(String(activeStepId || ''))
    && !tutorAffirmsPhrase(text)
    && !statesCompleteResult
    && !typedQuantityDisclosure
  ) return null;
  // Once the learner has explicitly attempted this owned quantity incorrectly,
  // its exact source-authored correction may state the value. The restriction
  // still applies before an attempt and to every free/generated variant.
  const correction = pick(concept.numeric_validation?.feedback_if_wrong, locale).value;
  const normalizedCorrections = correction
    ? [correction, stripInternalTrackerLanguage(correction)].map(value =>
      normalizeNumberWords(normalizeUnicode(String(value)).replace(/\\(?:approx|simeq)\b/giu, '≈'), locale))
    : [];
  if (normalizedCorrections.some(value => String(text).trim() === value.trim())
    && (numericResultAssertionStatus(studentMessage, concept, locale) === 'contradicted'
      || findNumericMismatchFeedback(concept, studentMessage, locale,
        { cart, targetId: activeStepId, requireOwnedClaim: true }) === correction)) return null;
  return {
    code: 'blocked_active_step_answer_reveal',
    concept_id: activeStepId,
  };
}

function tutorRevealsFutureConceptEvidence(text, cart, activeStepId, session,
  studentMessage = '', locale = DEFAULT_LOCALE) {
  const order = Array.isArray(cart?.concept_order) ? cart.concept_order : [];
  const activeIndex = order.indexOf(activeStepId);
  // An unresolvable step ID authorizes nothing. Scan the whole order so a
  // stale or unknown active step cannot bypass every downstream reveal check.
  const futureOrder = activeIndex < 0 ? order : order.slice(activeIndex + 1);
  const activeConcept = cart?.concepts?.[activeStepId];
  const activeRecoveryScaffold = pick(activeConcept?.recovery_scaffold, locale).value;
  if (activeRecoveryScaffold && String(text).includes(activeRecoveryScaffold)) return null;
  const affirms = tutorAffirmsPhrase(text);
  for (const conceptId of futureOrder) {
    if (session && !conceptIsBlockedOrUnlit(session, conceptId)) continue;
    const concept = cart?.concepts?.[conceptId];
    // Stating a named result discloses it even without praise. Require an
    // authored quantity owner: incidental numbers and partial calculations
    // must not become a blacklist of every future expected value.
    const hasQuantityOwner = (pickArray(concept?.numeric_validation?.required_keywords, locale).value || []).length > 0;
    const statesOwnedResult = hasQuantityOwner && statesExpectedNumericResult(text, concept, locale);
    // Authored math results can be source-owned without a numeric validator.
    // The active step may already have advanced when the tutor reply is written,
    // so also guard complete expressions from these future concepts.
    const statesAuthoredMathResult = tutorStatesAuthoredMathResult(
      text, concept, cart, conceptId, locale,
    );
    const statesAffirmedEvidence = affirms && conceptHasEvidence(concept, text, locale, { cart, conceptId });
    const statesFutureResult = statesOwnedResult || statesAuthoredMathResult || statesAffirmedEvidence;
    const learnerAlreadyVerifiedThisResult = statesOwnedResult
      && numericResultAssertionStatus(studentMessage, concept, locale) === 'verified'
      || ((statesAuthoredMathResult || statesAffirmedEvidence)
        && conceptHasEvidence(concept, studentMessage, locale, { cart, conceptId }));
    if (learnerAlreadyVerifiedThisResult) continue;
    if (!statesFutureResult) continue;
    return {
      code: 'blocked_future_step_answer_reveal',
      concept_id: conceptId,
    };
  }
  return null;
}

function tutorAffirmsWrongAnswerExpression(text, cart, activeStepId, session, locale) {
  const raw=String(text||'');
  // A direct expansion assertion is checked against the active authored source
  // and result with the same exact-rational interpretation used for learner receipts.
  // Questions, quotations, unsupported syntax, and ambiguous bindings stay unjudged.
  const routes=(cart?.solution_routes||[]).filter(route=>typeof route.source_expression==='string'
    &&Array.isArray(route.variables)&&Array.isArray(route.evidence_requirements));
  if(!routes.length){
    // Preserve the existing answer-choice guard for cartridges outside the
    // declared polynomial-route contract.
    const entry=answerConceptEntry(cart);
    const claimsSimplifiedExpression=/\b(?:simplified|equivalent|final)\s+(?:expression|fraction|result)\s+(?:is|=|:)|\bexpression\s+(?:is|=)\s+(?:indeed\s+)?/i.test(raw);
    if(!entry||(!tutorAffirmsPhrase(raw)&&!claimsSimplifiedExpression))return null;
    const [answerId,answerNode]=entry;
    const [correctLetter]=correctMcLetters(cart,locale);
    const problem=pick(cart?.problem_text,locale).value||pick(cart?.problem_text,DEFAULT_LOCALE).value||'';
    const optionPattern=correctLetter?new RegExp(`(?:^|\\n)\\s*${correctLetter}\\)\\s*([^\\n]+)`,'i'):null;
    const optionExpression=optionPattern?.exec(problem)?.[1]?.trim()||'';
    const answerShapeIsAlgebraic=/[a-z]\s*(?:²|\^?\d|[+\-*/])|[+\-*/]\s*[a-z]/i.test(optionExpression);
    if(!answerShapeIsAlgebraic)return null;
    const description=pick(answerNode?.description,locale).value||pick(answerNode?.description,DEFAULT_LOCALE).value||'';
    const describedExpression=description.includes(':')?description.split(':').slice(1).join(':').trim():'';
    const expected=[optionExpression,describedExpression].find(candidate=>/[+\-−*/^²()]/.test(candidate))||'';
    if(!expected)return null;
    const variables=[...new Set((expected.match(/\b[a-z]\b/gi)||['x']).map(value=>value.toLowerCase()))];
    const spec={type:'expression_equivalence',expected,variables};
    if(!expressionHasRequiredFormClaim(raw,spec)||expressionEquivalentEvidence(raw,spec))return null;
    return {code:'wrong_answer_expression_affirmation',concept_id:answerId};
  }
  if(/(?:^|\n)\s*(?:>|quote:|“|"|')/iu.test(raw))return null;
  // Read complete operands around an explicit mathematical relation. The right
  // operand is kept whole (except an explicit contrast clause) before binding.
  const assertion=/(?:the\s+)?(?:expression|result)\s+(.+?)\s+(?:is\s+(?:the\s+)?(?:correct\s+)?expansion\s+of|is\s+equivalent\s+to|equals|=)\s+(.+?)(?=,\s*not\b|[.!?]|$)/giu;
  const bareAssertion=/(?<![\p{L}\p{N}_])([+-]?(?:\d|\(|[a-z](?=\s*(?:\^|[²³⁴⁵⁶⁷⁸⁹]|[+*/-])))[\p{L}\p{N}_\s^²³⁴⁵⁶⁷⁸⁹().,+\-*/×·÷−–—]*?)\s+(?:is\s+(?:the\s+)?(?:correct\s+)?expansion\s+of|is\s+equivalent\s+to|equals|=)\s+([\p{L}\p{N}_\s^²³⁴⁵⁶⁷⁸⁹().,+\-*/×·÷−–—]+?)(?=,\s*not\b|[.!?]|$)/giu;
  for(const match of [...raw.matchAll(assertion),...raw.matchAll(bareAssertion)]){
    if(raw[match.index+match[0].length]==='?')continue;
    const prefix=raw.slice(0,match.index).trimEnd();
    if(prefix&&!/(?:^|\b(?:the|a|an)\s+)(?:final\s+)?(?:expression|result|answer)\s*$/iu.test(prefix)
      && !/[.!?]\s*$/u.test(prefix))continue;
    const claimed=match[1].trim(),source=match[2].trim();
    for(const route of routes){
      const expected=route.evidence_requirements.find(item=>item?.type==='expression_equivalence')?.expected;
      if(typeof expected!=='string')continue;
      const sourceBinding=evaluateExactPolynomialRelation(source,route.source_expression,route.variables,{role:'tutor',ownership:'authored_source'});
      if(sourceBinding.status!=='supported'||sourceBinding.relation!=='equivalent')continue;
      const result=evaluateExactPolynomialRelation(claimed,expected,route.variables,{role:'tutor',ownership:'asserted_result'});
      if(result.status==='supported'&&result.relation==='different')return {code:'wrong_answer_expression_affirmation',concept_id:route.concept_id||activeStepId||null};
    }
  }
  return null;
}

// A tutor can assert a false substitution without writing an equals sign.
// Verify an adopted full two-factor multiplication against a declared source
// expression before delivery. This uses cartridge math, never a question ID or
// a list of forbidden coefficients. Unsupported syntax remains unknown here.
function tutorClaimsUnsupportedAlgebraicFactors(text, cart) {
  const routes = (cart?.solution_routes || []).filter(route =>
    typeof route.source_expression === 'string' && Array.isArray(route.variables) && route.variables.length);
  if (!routes.length) return null;
  const unquoted = String(text || '').replace(/"[^"\r\n]*"|“[^”\r\n]*”/gu, ' ');
  const factors = /\b(?:multiply|multiplying|product\s+of)\s*\(([^()]{1,160})\)\s*(?:by|and|×|\*|par|et)\s*\(([^()]{1,160})\)/giu;
  const polynomialDegree = (expression, variable) => {
    try {
      const values = [256, 512, 1024].map(value => Math.abs(evaluateMathExpression(expression, { [variable]: value })));
      if (values.some(value => !Number.isFinite(value) || value < 1e-8)) return null;
      const first = Math.log2(values[1] / values[0]);
      const second = Math.log2(values[2] / values[1]);
      const degree = Math.round(second);
      return degree >= 0 && degree <= 12 && Math.abs(first - second) < 0.35
        && Math.abs(second - degree) < 0.2 ? degree : null;
    } catch { return null; }
  };
  for (const match of unquoted.matchAll(factors)) {
    const clauseStart = Math.max(unquoted.lastIndexOf('.', match.index), unquoted.lastIndexOf('?', match.index),
      unquoted.lastIndexOf('!', match.index), unquoted.lastIndexOf('\n', match.index));
    const framing = unquoted.slice(clauseStart + 1, match.index);
    if (/\b(?:if|suppose|hypothetically|wrong|incorrect|not|never)\b/iu.test(framing)) continue;
    const candidates = routes.filter(route => route.variables.some(variable =>
      new RegExp(`\\b${variable}\\b|\\d${variable}\\b`, 'i').test(match[1] + match[2])));
    if (!candidates.length) continue;
    let checked = false;
    let supported = false;
    for (const route of candidates) {
      let routeChecked = false;
      let routeContradicted = false;
      for (const sample of [0, 1, 2, 3, 5]) {
        const variables = Object.fromEntries(route.variables.map((variable, index) => [variable, sample + index]));
        try {
          const product = evaluateMathExpression(`(${match[1]})*(${match[2]})`, variables);
          const source = evaluateMathExpression(route.source_expression, variables);
          routeChecked = true;
          if (Math.abs(product - source) > 1e-8 * Math.max(1, Math.abs(source))) {
            routeContradicted = true;
            break;
          }
        } catch { routeChecked = false; break; }
      }
      checked ||= routeChecked;
      if (routeChecked && !routeContradicted) supported = true;
    }
    if (checked && !supported) {
      // A learner may introduce a separate, lower-degree example while asking
      // why multiplication works. The route-source equivalence guard owns only
      // factors presented as work on the source expression; a self-contained
      // example is still checked by the ordinary arithmetic/equality guards.
      const sourceFraming = /\b(?:original|given|target|equivalent|problem)\b/iu.test(framing);
      const independentExample = !sourceFraming && candidates.every(route => {
        if (route.variables.length !== 1) return false;
        const sourceDegree = polynomialDegree(route.source_expression, route.variables[0]);
        const claimDegree = polynomialDegree(`(${match[1]})*(${match[2]})`, route.variables[0]);
        return sourceDegree !== null && claimDegree !== null && sourceDegree !== claimDegree;
      });
      if (!independentExample) return { code: 'unsupported_algebraic_factor_claim' };
    }
  }
  return null;
}

function tutorAffirmsWrongOrPrematureMcOption(text, cart, activeStepId, session, locale = DEFAULT_LOCALE) {
  const entry = answerConceptEntry(cart);
  const correct = correctMcLetters(cart, locale);
  if (!entry || correct.length !== 1) return null;
  const [answerId] = entry;
  const affirmed = affirmedMcOptionLetters(text);
  if (!affirmed.length) return null;

  for (const item of affirmed) {
    if (item.letter !== correct[0]) {
      return {
        code: 'wrong_mc_option_affirmation',
        affirmed: item.letter,
        expected: correct[0],
        concept_id: answerId,
      };
    }
  }

  const answerActive = activeStepId === answerId;
  const answerLit = conceptIsLit(session, answerId);
  if (!answerActive && !answerLit) {
    return {
      code: 'premature_mc_option_affirmation',
      affirmed: correct[0],
      concept_id: answerId,
    };
  }
  return null;
}

function numericContextKeywords(node, locale = DEFAULT_LOCALE) {
  const keywords = Array.from(new Set([
    ...pickArray(node?.evidence_keywords, locale).value,
    ...pickArray(node?.evidence_keywords, 'en').value,
    ...pickArray(node?.numeric_validation?.required_keywords, locale).value,
    ...pickArray(node?.numeric_validation?.required_keywords, 'en').value,
  ]));
  return keywords.filter((kw) => /\d|sin|cos|tan|BC|AB|BD|angle/i.test(String(kw)));
}

function tutorAffirmsPhrase(text) {
  return TUTOR_AFFIRMATION_RE.test(String(text || ''));
}

function tutorStatesActiveNumericResult(text, concept, locale = DEFAULT_LOCALE) {
  const spec = concept?.numeric_validation;
  const expected = Number(spec?.expected);
  const tolerance = Number(spec?.tolerance ?? 0.01);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return false;
  const raw = String(text || '');
  const concludedSegments = raw.match(/\b(?:donc|so|therefore|thus|hence)\b[^.!?\n]{0,180}/gi) || [];
  if (concludedSegments.some((segment) => numericValueMatch(segment, expected, tolerance))) {
    return true;
  }
  const directEvidence = uniqueStrings([
    ...pickArray(concept?.evidence_keywords, locale).value,
    ...pickArray(concept?.evidence_keywords, DEFAULT_LOCALE).value,
  ]).filter((phrase) => numericValueMatch(phrase, expected, tolerance)
    && /(?:=|≈|→)|\b(?:is|est|equals?|vaut|donne)\b/i.test(phrase));
  return directEvidence.some((phrase) => {
    const regex = leakagePhraseRegExp(phrase, 'gi');
    if (!regex) return false;
    for (const match of raw.matchAll(regex)) {
      const before = raw.slice(0, match.index);
      if (/(?:^|[\n.!?])\s*$/.test(before)) return true;
      if (/\b(?:donc|so|therefore|thus|hence|we\s+(?:get|find)|on\s+(?:obtient|trouve))\s*[,;:]?\s*$/i.test(before)) {
        return true;
      }
    }
    return false;
  });
}

function latestStudentMessage(session, studentMessage) {
  if (studentMessage) return String(studentMessage);
  const history = Array.isArray(session?.history) ? session.history : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role === 'user') return String(history[index]?.content || '');
  }
  return '';
}

function tutorReplyCorrectsMisconception(text) {
  return /\b(?:careful|not\s+quite|not\s+exactly|not\s+(?:valid|correct|right)|is\s+not\s+(?:valid|correct|right)|actually|instead|recheck|check|wrong|incorrect|invalid|mixed\s+up|doesn'?t|isn'?t|rather\s+than)\b/i
    .test(String(text || ''));
}

function tutorAffirmsMathSetup(text) {
  return /\b(?:setup|equation|formula|side\s+pairing|relation(?:ship)?)\b[^.!?]{0,55}\b(?:valid|correct|right|sound)\b/i.test(String(text || ''))
    || /\b(?:valid|correct|right|sound)\b[^.!?]{0,55}\b(?:setup|equation|formula|side\s+pairing|relation(?:ship)?)\b/i.test(String(text || ''));
}

function tutorAffirmsRecentStudentMisconception(reply, cart, activeStepId, session, studentMessage, locale = DEFAULT_LOCALE) {
  // A misconception can be adopted WITHOUT praise. Requiring an affirming phrase
  // ("Excellent!", "Correct!") let neutral wording through: on s3q02 the tutor
  // replied "The coefficients are 9, -6, and 4." after the learner proposed the
  // wrong middle coefficient (source: -12x). Stating a wrong value as fact is a
  // stronger endorsement than praising it, because the learner has no cue at all.
  //
  // The reply either affirms or adopts the same declared wrong assertion.
  // Keep that assertion's concept owner even after the active step changes.
  if (tutorReplyCorrectsMisconception(reply)) return null;
  const recentStudent = latestStudentMessage(session, studentMessage);
  if (!recentStudent) return null;
  const conceptIds = Array.from(new Set([
    activeStepId,
    ...(cart?.concept_order || Object.keys(cart?.concepts || {})),
  ].filter(Boolean)));
  const listed = conceptIds
    .map(conceptId => tutorTeachesListedMisconception(recentStudent, cart, conceptId, locale))
    .find(Boolean);
  if (!listed) return null;
  if (isAuthoredMisconceptionCorrection(reply, cart.concepts[listed.concept_id], locale, listed.key)) return null;
  const affirmsMathMisconception = listed.trigger === 'cosine_law_side_roles' && tutorAffirmsMathSetup(reply);
  if (!tutorAffirmsPhrase(reply) && !tutorRestatesMisconception(reply, cart, listed, locale) && !affirmsMathMisconception) {
    return null;
  }
  return {
    code: 'affirmed_student_misconception',
    misconception_code: listed.code,
    key: listed.key,
    concept_id: listed.concept_id,
  };
}

/**
 * Reuse the same assertion/negation owner for learner and tutor. A changed
 * active step does not license a previously identified false assertion.
 */
function tutorRestatesMisconception(reply, cart, listed, locale = DEFAULT_LOCALE) {
  const adopted = tutorTeachesListedMisconception(reply, cart, listed.concept_id, locale);
  return adopted?.key === listed.key;
}

function tutorAffirmsUnlitNumericResult(text, cart, session, locale = DEFAULT_LOCALE) {
  if (!cart?.concepts || !session?.conceptStates) return null;
  const raw = String(text || '');
  if (!tutorAffirmsPhrase(raw)) return null;

  for (const [conceptId, node] of Object.entries(cart.concepts)) {
    if (conceptIsLit(session, conceptId)) continue;
    const spec = node?.numeric_validation;
    const expected = Number(spec?.expected);
    const tolerance = Number(spec?.tolerance ?? 0.01);
    if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) continue;

    if (!numericValueMatch(raw, expected, tolerance)) continue;

    const contextKeywords = numericContextKeywords(node, locale);
    if (contextKeywords.length > 0 && !contextKeywords.some((kw) => keywordMatch(raw, kw))) {
      continue;
    }

    return {
      code: 'premature_numeric_affirmation',
      concept_id: conceptId,
      expected,
    };
  }
  return null;
}

function tutorAffirmsUnverifiedNumericWork(text, cart, session, studentMessage, locale = DEFAULT_LOCALE) {
  if (!cart?.concepts || !String(text || '').trim()) return null;
  const segments = String(text).split(/(?<=[!?])\s+|\n+|(?<=\.)\s+(?=[A-ZÀ-Þ])/u).filter(Boolean);
  const workAssessment = /\b(?:calculation|computation|result|value|answer|evaluation|derivation|calcul|résultat|valeur|réponse|évaluation|démarche)\b/iu;

  for (const [conceptId, node] of Object.entries(cart.concepts)) {
    if (!node?.numeric_validation || conceptIsLit(session, conceptId)) continue;
    const expected = Number(node.numeric_validation.expected);
    if (!Number.isFinite(expected)) continue;
    const labels = uniqueStrings([
      ...pickArray(node.numeric_validation.required_keywords, locale).value,
      ...pickArray(node.numeric_validation.required_keywords, DEFAULT_LOCALE).value,
    ]).filter(label => String(label).trim().length >= 2);
    if (!labels.length || conceptHasEvidence(node, studentMessage, locale, { cart, conceptId })) continue;

    const unearnedAssessment = segments.some(segment => (
      workAssessment.test(segment)
      && tutorAffirmsPhrase(segment)
      && !tutorReplyCorrectsMisconception(segment)
      && labels.some(label => keywordMatch(segment, label))
    ));
    if (unearnedAssessment) {
      return { code: 'unverified_numeric_work_judgment', concept_id: conceptId };
    }
  }
  return null;
}

function declaredNumericAssertionStatuses(text, cart, locale = DEFAULT_LOCALE) {
  return Object.entries(cart?.concepts || {}).flatMap(([conceptId, node]) => {
    if (!node?.numeric_validation) return [];
    const status = numericResultAssertionStatus(text, node, locale);
    return status === 'missing' ? [] : [{ conceptId, node, status }];
  });
}

function tutorContradictsDeclaredNumericResult(text, cart, locale = DEFAULT_LOCALE) {
  const contradicted = declaredNumericAssertionStatuses(text, cart, locale)
    .find(item => item.status === 'contradicted');
  if (contradicted) return {
    code: 'wrong_numeric_affirmation',
    concept_id: contradicted.conceptId,
    expected: contradicted.node.numeric_validation.expected,
  };
  // A reversed noun phrase ("14,990 liters remaining") can be an assertion
  // even when the strict learner-evidence parser leaves it unknown. Tutor
  // output must not affirm it as a fact. This is rejection-only: it never
  // awards learner evidence or bypasses the stricter completion contract.
  const grouped = locale === 'en'
    ? String(text).replace(/(?<!\d)\d{1,3}(?:,\d{3})+(?!\d)/gu, value => value.replace(/,/gu, ''))
    : String(text);
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    const validation = node?.numeric_validation;
    if (!Number.isFinite(Number(validation?.expected))) continue;
    // A single generic noun such as "height" can refer to a different shape.
    // The fallback is only for the specific multiword quantity phrase that
    // the strict parser missed; ordinary scalar ownership stays strict.
    const aliases = (pickArray(validation.required_keywords, locale).value || [])
      .filter(alias => /\s/u.test(String(alias).trim()));
    if (!aliases.length) continue;
    for (const clause of assertionClauses(quantityAssertionText(grouped))) {
      if (tutorReplyCorrectsMisconception(clause)) continue;
      const claim = assessQuantityClaim(clause, {
        aliases, expected: validation.expected, tolerance: validation.tolerance || 0,
      });
      if (claim.found && !claim.valid) return {
        code: 'wrong_numeric_affirmation', concept_id: conceptId,
        expected: validation.expected,
      };
    }
  }
  return null;
}

function wholeWorkPositiveAssessment(clause) {
  const raw = String(clause || '');
  const negated = /\b(?:not|isn'?t|wasn'?t|never)\s+(?:mathematically\s+)?(?:correct|right|valid|sound|accurate|consistent)\b|\b(?:incorrect|wrong|invalid|unsound|inaccurate|inconsistent)\b/iu.test(raw);
  if (negated || tutorReplyCorrectsMisconception(raw)) return false;
  // Require an explicit object for “all/every”. Without it, “all three side
  // lengths” was parsed as a judgment that all learner work was correct, so a
  // safe acknowledgement of a method was rejected as numeric answer praise.
  const subject = /\b(?:your|the\s+(?:student|learner)['’]s)\s+(?:calculation|work|answer|result|reasoning)|\b(?:everything|all|every)\s+(?:(?:of\s+)?(?:your\s+)?(?:calculations?|work|answers?|results?|reasoning)|thing)|\b(?:the\s+)?(?:whole|entire|full)\s+(?:calculation|work|answer|result|reasoning)|\b(?:ton|ta|votre)\s+(?:calcul|travail|réponse|résultat|raisonnement)/iu;
  const positiveJudgment = /\b(?:is|was|looks?|seems?|are|were)\s+(?:mathematically\s+)?(?:correct|right|valid|sound|accurate|consistent|solid)\b|\b(?:est|était|semble|sont|étaient)\s+(?:mathématiquement\s+)?(?:correcte?s?|juste?s?|valide?s?|exacte?s?|cohérent(?:e)?s?|solide?s?)\b/iu;
  return subject.test(raw) && positiveJudgment.test(raw);
}

function tutorPraisesContradictedDeclaredResult(text, cart, session, studentMessage, locale = DEFAULT_LOCALE) {
  const studentStatuses = declaredNumericAssertionStatuses(studentMessage, cart, locale);
  const contradicted = studentStatuses.filter(item => item.status === 'contradicted');
  const clauses = assertionClauses(text);
  // A judgment about the learner's whole calculation needs the same authority
  // that closes the lesson: literal full mastery or an accepted solution-route
  // receipt. UNKNOWN numeric syntax is never evidence that all work is valid.
  if (!isLessonComplete(cart, session) && clauses.some(wholeWorkPositiveAssessment)) {
    traceTutorGuardDecision('whole_work_positive_assessment', {
      contradicted_concepts: contradicted.map(item => item.conceptId),
      lesson_complete: false,
    });
    return { code: 'wrong_numeric_attempt_praise', concept_id: contradicted[0]?.conceptId || null };
  }
  if (!contradicted.length) return null;
  const verified = studentStatuses.filter(item => item.status === 'verified'
    || conceptIsLit(session, item.conceptId));
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    if (conceptIsLit(session, conceptId) && node?.numeric_validation
      && !verified.some(item => item.conceptId === conceptId)) {
      verified.push({ conceptId, node, status: 'verified' });
    }
  }
  for (const clause of clauses) {
    // A correction can contain the same positive word ("not correct") without
    // adopting the learner's result. Conversely, a whole-work validity
    // judgment is an endorsement even when it does not use the usual praise
    // vocabulary. Keep the latter structural: it must assess the learner's
    // calculation/work/result, not merely contain an isolated adjective.
    if (tutorReplyCorrectsMisconception(clause)
      || /\b(?:not|isn'?t|wasn'?t|never)\s+(?:mathematically\s+)?(?:correct|right|valid|sound|accurate|consistent)\b|\b(?:incorrect|wrong|invalid|unsound|inaccurate|inconsistent)\b/iu.test(clause)) continue;
    if (!tutorAffirmsPhrase(clause) && !wholeWorkPositiveAssessment(clause)) continue;
    const mentions = item => pickArray(item.node.numeric_validation?.required_keywords, locale).value
      .some(alias => keywordMatch(clause, alias));
    const contradictedClaim = contradicted.find(mentions);
    if (contradictedClaim) {
      traceTutorGuardDecision('affirmed_contradicted_numeric_claim', {
        concept_id: contradictedClaim.conceptId,
        verified_concepts: verified.map(item => item.conceptId),
      });
      return { code: 'wrong_numeric_attempt_praise', concept_id: contradictedClaim.conceptId };
    }
    // An acknowledgement is scoped only by a named quantity verified in this
    // message or the accepted session state. A correct result elsewhere in the
    // reply does not turn a blanket “all correct” clause into a specific one.
    if (!verified.some(mentions)) {
      traceTutorGuardDecision('unverified_numeric_claim_acknowledgement', {
        fallback_concept_id: contradicted[0].conceptId,
        verified_concepts: verified.map(item => item.conceptId),
      });
      return { code: 'wrong_numeric_attempt_praise', concept_id: contradicted[0].conceptId };
    }
  }
  return null;
}

function typedQuantityFailure(text, cart, activeStepId, session, studentMessage, locale) {
  const active = cart?.concepts?.[activeStepId];
  const aliasKey = alias => String(alias).normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  const activeAliases = new Set([
    ...evidenceValidationSpecs(active || {}).flatMap(spec => spec.type === 'quantity_claims'
      ? spec.claims.flatMap(claim => claim.aliases) : []),
    ...(pickArray(active?.numeric_validation?.required_keywords, locale).value || []),
  ].map(aliasKey));
  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    const specs = evidenceValidationSpecs(node).filter(spec => spec.type === 'quantity_claims');
    // numeric_validation is also an authored quantity contract. Keep it in
    // the same cross-concept contradiction check as structured quantity
    // claims, so a later tutor turn cannot contradict a previously taught
    // quantity merely because the graph cursor has moved on.
    const numeric = node?.numeric_validation;
    const numericExpected = Number(numeric?.expected);
    if (Number.isFinite(numericExpected)) {
      const aliases = uniqueStrings([
        ...pickArray(numeric.required_keywords, locale).value,
        ...(numeric.required_keywords && typeof numeric.required_keywords === 'object'
          ? Object.values(numeric.required_keywords).flatMap(value => Array.isArray(value) ? value : []) : []),
      ]).filter(alias => String(alias).trim())
        .filter(alias => conceptId === activeStepId
          || (!activeAliases.has(aliasKey(alias))
            && (String(alias).trim().split(/\s+/u).length > 1 || /^[A-Z]{2,4}$/u.test(String(alias).trim()))));
      if (aliases.length) specs.push({
        type: 'quantity_claims',
        contradictionOnly: true,
        claims: [{ aliases, expected: numericExpected, tolerance: Number(numeric.tolerance ?? 0) }],
      });
    }
    if (!specs.length) continue;
    const proof = scopedQuantityComponents(cart, session || { history: [] }, conceptId, studentMessage || '', locale);
    for (const [specIndex, spec] of specs.entries()) {
      for (const [index, claim] of spec.claims.entries()) {
        // Generic names (x, slope, area...) can legitimately recur on later
        // steps. They refer to the active task, not every matching bank label.
        // Distinct non-active aliases still carry their own disclosure checks.
        const aliases = conceptId === activeStepId ? claim.aliases
          : claim.aliases.filter(alias => !activeAliases.has(aliasKey(alias)));
        if (!aliases.length) continue;
        const claimText = spec.contradictionOnly
          ? String(text).replace(/\b(\d{1,3}),(?=\d{3}\b)/gu, '$1')
          : text;
        const scopedClaimText = spec.contradictionOnly && conceptId === activeStepId
          ? withoutVerifiedSourceGroupResultClauses(claimText, cart, session, activeStepId,
            locale, studentMessage)
          : claimText;
        const assessment = assessQuantityClaim(scopedClaimText, { ...claim, aliases });
        if (!assessment.found) continue;
        if (!assessment.valid) return { code: 'wrong_numeric_affirmation', concept_id: conceptId, expected: claim.expected };
        if (spec.contradictionOnly) continue;
        if (conceptIsLit(session, conceptId) || proof[specIndex]?.states[index] === 'verified') continue;
        return { code: conceptId === activeStepId ? 'blocked_active_step_answer_reveal' : 'blocked_future_step_answer_reveal', concept_id: conceptId };
      }
    }
  }
  return null;
}

function extractAffirmedResultValues(text) {
  const raw = String(text || '');
  const values = [];
  let cursor = 0;
  for (const clause of assertionClauses(raw)) {
    const clauseIndex = raw.indexOf(clause, cursor);
    if (clauseIndex < 0) continue;
    cursor = clauseIndex + clause.length;
    const affirmedCalculation = /\b(?:sum|total|somme)\b[^.!?]{0,30}\b(?:correct(?:ly)?|correctement)\b[^.!?]{0,160}/giu;
    for (const match of clause.matchAll(affirmedCalculation)) {
      const numericValues = extractNumericValues(match[0]);
      if (numericValues.length > 0) values.push({
        value: numericValues[numericValues.length - 1],
        index: clauseIndex + match.index,
        claim: clause,
      });
    }
    const patterns = [
      /\b(?:area|answer|result|value|total|sum|aire|réponse|résultat|valeur|somme)\b[^.!?]{0,60}\b(?:is|est|vaut|=|≈|about|approximately|around|environ|as)\s*(?:indeed|bien)?\s*(?:=|≈|about|approximately|around|environ)?\s*([-+]?\d+(?:[.,]\d+)?)/giu,
      /\b(?:indeed\s+)?(?:gives?|equals?|comes\s+out\s+to|results?\s+in)\s*(?:(?:us|me|you|them|him|her)\s+)?(?:about|approximately|around)?\s*([-+]?\d+(?:[.,]\d+)?)/giu,
      /(?:(?:\bnous|\bme|\bte|\bvous|\bleur)\s+)?\b(?:donne(?:nt)?|vaut|font)\s*(?:environ|approximativement)?\s*([-+]?\d+(?:[.,]\d+)?)/giu,
    ];
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(clause)) !== null) {
        const value = parseLocalizedFloat(match[1]);
        if (value !== null) values.push({ value, index: clauseIndex + match.index, claim: clause });
      }
    }
  }
  return values.filter((item, index) => !values.slice(0, index).some(previous => (
    previous.value === item.value && previous.index === item.index && previous.claim === item.claim
  )));
}


function replyMentionsActiveNumericTarget(text, activeStepId) {
  const raw = String(text || '').toLowerCase();
  const areaTarget = String(activeStepId || '').toLowerCase().match(/area_([a-z0-9]+)/)?.[1];
  if (areaTarget) {
    return new RegExp(`\\b(?:area\\s*(?:of\\s+)?(?:triangle\\s+)?\\(?\\s*${areaTarget}\\s*\\)?|triangle\\s+${areaTarget}|${areaTarget})(?![\\p{L}\\p{N}_])`, 'iu').test(raw);
  }
  const sumTarget = String(activeStepId || '').toLowerCase().match(/sum_group_([0-9]+)/)?.[1];
  if (sumTarget) {
    return new RegExp(`\\b(?:sum\\s+group\\s+${sumTarget}|group\\s+${sumTarget})\\b`, 'i').test(raw);
  }
  return true;
}

function sourceGroupResultClaim(raw, index, claim, cart, session, activeStepId, locale, currentMessage = '') {
  const number = String.raw`-?\d+(?:[.,]\d+)?`;
  const statement = String(claim).replace(/\*\*/g, '').trim().replace(/[.!]$/, '');
  const grouping = resolveSourceGrouping(cart, session, activeStepId, raw, locale, currentMessage);
  const normalizedClaim = text => String(text).toLowerCase().replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().replace(/[.!]$/, '');
  const namedGroup = grouping?.resultClaims?.find(item => normalizedClaim(item.text) === normalizedClaim(statement));
  if (namedGroup) return { expected: namedGroup.expected };
  const relation = String.raw`\s+(?:is|est|vaut|=|≈)\s+`;
  const direct = statement.match(new RegExp(`^(?:(?:the )?(?:sum|total) of (?:the )?(${number})s|(?:la somme|le total) des (${number}))${relation}(${number})$`, 'iu'));
  let group = direct?.[1] || direct?.[2];
  if (!direct) {
    if (!new RegExp(`^(?:their (?:sum|total)|leur (?:somme|total))${relation}${number}$`, 'iu').test(statement)) return null;
    const before = raw.slice(0, index).replace(/\*\*/g, '');
    const sentence = before.split(/[!?;\n]|\.(?!\d)/u).at(-1);
    const mentions = [...sentence.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(${number})s\\b|\\bles\\s+(${number})(?![\\p{L}\\p{N}])`, 'giu'))]
      .filter(match => !numericValueNegatedNear(sentence, match.index));
    const values = [...new Set(mentions.map(match => Number((match[1] || match[2]).replace(',', '.'))))];
    if (values.length !== 1) return null;
    group = String(values[0]);
  }
  // The source-backed group owns this result, not the active whole-sum alias.
  // The reference is closed and local to the assertion, never a value-based
  // exemption for every other claim in the reply.
  const task = bindSourceSubtask(cart, session, activeStepId, locale === 'fr'
    ? `Quelle est la somme des ${group}?` : `What is the sum of the ${group}s?`, locale);
  if (!task) return null;
  const terms = authoredAdditiveTerms(cart, session, activeStepId, locale)?.filter(value => value === Number(group.replace(',', '.')));
  return terms?.length ? { expected: terms.reduce((sum, value) => sum + value, 0) } : null;
}

function withoutVerifiedSourceGroupResultClauses(text, cart, session, activeStepId, locale, currentMessage = '') {
  const raw = String(text || '').replace(/\*\*/g, '');
  let cursor = 0;
  return assertionClauses(raw).filter(clause => {
    const index = raw.indexOf(clause, cursor);
    if (index < 0) return true;
    cursor = index + clause.length;
    const group = sourceGroupResultClaim(raw, index, clause, cart, session,
      activeStepId, locale, currentMessage);
    const values = extractAffirmedResultValues(clause);
    return !(group && values.length === 1 && Math.abs(values[0].value - group.expected) <= 1e-10);
  }).join('\n');
}

function claimsWholeSourceSum(claim, cart, activeStepId) {
  if (cart?.concepts?.[activeStepId]?.source_collection?.operation !== 'sum') return false;
  const statement = String(claim || '');
  // Keep this owner local to the asserted result. A group subtotal elsewhere
  // in the reply cannot turn an explicit whole-collection sum into a subtotal.
  return /\b(?:add(?:ing)?|sum(?:ming)?|combin(?:e|es|ing))\b[^.!?]{0,35}\b(?:all|every|entire|whole)\s+(?:the\s+)?(?:data|values?|numbers?|entries)\b/iu.test(statement)
    || /\bcombin(?:e|es|ing)\s+(?:the\s+)?data\b/iu.test(statement)
    || /\b(?:additionner|additionnons|additionne|ajouter|ajoutons)\b[^.!?]{0,35}\b(?:toutes?\s+les|tous\s+les)\s+(?:valeurs|nombres|donn[ée]es)\b/iu.test(statement)
    || /\b(?:la\s+)?somme\s+(?:de\s+)?(?:toutes?\s+les|ces)\s+(?:valeurs|nombres|donn[ée]es)\b/iu.test(statement);
}

function tutorClaimsWrongNumericForActiveConcept(text, cart, activeStepId, session, locale = DEFAULT_LOCALE, currentMessage = '') {
  if (!activeStepId || !cart?.concepts?.[activeStepId]) return null;
  if (session && session.conceptStates?.[activeStepId] === 'LIT') return null;
  const raw = String(text || '');
  if (!replyMentionsActiveNumericTarget(raw, activeStepId)) return null;
  const spec = cart.concepts[activeStepId]?.numeric_validation;
  const expected = Number(spec?.expected);
  const tolerance = Number(spec?.tolerance ?? 0.01);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return null;
  const localizedNames = spec.required_keywords && typeof spec.required_keywords === 'object'
    ? Object.values(spec.required_keywords).flatMap(value => Array.isArray(value) ? value : [])
    : [];
  const activeNames = uniqueStrings([
    ...pickArray(spec.required_keywords, 'en').value,
    ...localizedNames,
    // Concept IDs such as `area_JPV` carry the authored quantity identity
    // even when a legacy cartridge omitted required_keywords.
    ...(() => {
      const area = String(activeStepId).match(/^area_([a-z0-9]+)$/i)?.[1];
      return area ? [`area ${area}`, `area(${area})`, `triangle ${area}`, area] : [];
    })(),
  ]).filter(term => !/\d|[=≈]/.test(term));

  // Grouped totals are source-owned sub-results of an active sum step; retain
  // their dedicated validation before judging the active quantity itself.
  for (const { value, index, claim } of extractAffirmedResultValues(raw)) {
    if (numericValueNegatedNear(raw, index)) continue;
    const group = sourceGroupResultClaim(raw, index, claim, cart, session, activeStepId, locale, currentMessage);
    if (group) {
      if (Math.abs(value - group.expected) <= 1e-10) continue;
      return { code: 'wrong_numeric_affirmation', concept_id: activeStepId, expected: group.expected, affirmed: value };
    }
    // An extracted result (including an equation coefficient) belongs to the
    // active check only when this clause names that quantity. Do not bind every
    // affirmed number in an alternate derivation to the graph cursor.
    // "total drained" in a separate rate example is not the active step's
    // named result. A generic final answer/result/value still belongs to the
    // active task, but an unowned total does not.
    const namesActiveQuantity = activeNames.some(term => keywordMatch(claim, term));
    const namesGenericFinal = /\b(?:final\s+)?(?:answer|result|value)\b/iu.test(claim);
    if (!namesActiveQuantity && !namesGenericFinal && !claimsWholeSourceSum(claim, cart, activeStepId)) continue;
    if (Math.abs(value - expected) <= tolerance) continue;
    return { code: 'wrong_numeric_affirmation', concept_id: activeStepId, expected, affirmed: value };
  }

  // A number is compared with this step only when its declared quantity is
  // actually asserted here. In particular, coefficients and givens in an
  // equation for another quantity are not the active result. Negated claims
  // remain available as corrections; unsupported expressions stay unknown.
  let clauseCursor = 0;
  for (const clause of assertionClauses(raw)) {
    const clauseIndex = raw.indexOf(clause, clauseCursor);
    if (clauseIndex >= 0) clauseCursor = clauseIndex + clause.length;
    // The quantity parser also recognizes the generic word "sum". A single
    // source-bound group result belongs to that group, even when its clause
    // says "their sum" without repeating the group name.
    if (clauseIndex >= 0) {
      const group = sourceGroupResultClaim(raw, clauseIndex, clause, cart, session,
        activeStepId, locale, currentMessage);
      const values = extractAffirmedResultValues(clause);
      if (group && values.length === 1 && Math.abs(values[0].value - group.expected) <= 1e-10) continue;
    }
    const claim = assessQuantityClaim(clause, { aliases: activeNames, expected, tolerance });
    if (!claim.found || claim.valid || tutorReplyCorrectsMisconception(clause)) continue;
    return { code: 'wrong_numeric_affirmation', concept_id: activeStepId, expected };
  }
  return null;
}

function productFormulaSineAngles(concept) {
  return (concept?.proportion_validation?.factors || [])
    .map((factor) => String(factor || '').match(/\bsin\s*\(?\s*(\d+(?:[.,]\d+)?)\s*°?\)?/i)?.[1])
    .filter(Boolean)
    .map(parseLocalizedFloat)
    .filter((value) => value !== null);
}

function degreeNumberSource(degree) {
  const rounded = Math.round(Number(degree) * 1000) / 1000;
  return numberValueSource(String(rounded));
}

function productFormulaAngleClaimIsNegated(text, degreeSource) {
  const raw = String(text || '');
  return new RegExp(`\\b(?:not|no|isn'?t|never|don'?t|do\\s+not)\\b[^.!?]{0,60}\\b${degreeSource}\\s*(?:°|degrees)?`, 'i').test(raw)
    || new RegExp(`\\b${degreeSource}\\s*(?:°|degrees)?\\b[^.!?]{0,60}\\b(?:not|wrong|incorrect)\\b`, 'i').test(raw);
}

function tutorContradictsActiveProductFormulaAngle(text, cart, activeStepId) {
  const concept = activeStepId ? cart?.concepts?.[activeStepId] : null;
  if (concept?.proportion_validation?.type !== 'product_formula') return null;
  const expected = productFormulaSineAngles(concept);
  if (!expected.length) return null;
  const raw = String(text || '');
  if (!/\b(?:included\s+angle|sin)\b/i.test(raw)) return null;

  const mentioned = new Set();
  let match;
  const degreeRe = /\b(\d+(?:[.,]\d+)?)\s*(?:°|degrees)\b/gi;
  while ((match = degreeRe.exec(raw)) !== null) {
    const value = parseLocalizedFloat(match[1]);
    if (value !== null) mentioned.add(value);
  }
  const sinRe = /\bsin\s*\(?\s*(\d+(?:[.,]\d+)?)\s*°?\)?/gi;
  while ((match = sinRe.exec(raw)) !== null) {
    const value = parseLocalizedFloat(match[1]);
    if (value !== null) mentioned.add(value);
  }

  for (const degree of mentioned) {
    if (expected.some((target) => Math.abs(target - degree) < 0.01)) continue;
    const degreeSource = degreeNumberSource(degree);
    if (productFormulaAngleClaimIsNegated(raw, degreeSource)) continue;
    const wrongIncluded = new RegExp(`\\bincluded\\s+angle\\b[^.!?]{0,120}\\b(?:is|as|=|measure(?:s)?|would\\s+be|should\\s+be)\\s*(?:about\\s+)?${degreeSource}\\s*(?:°|degrees)?\\b`, 'i');
    const wrongSine = new RegExp(`\\b(?:area|1\\s*/\\s*2|0\\.5|half|included\\s+angle)\\b[^.!?]{0,140}\\bsin\\s*\\(?\\s*${degreeSource}\\s*(?:°|degrees)?\\)?`, 'i');
    if (wrongIncluded.test(raw) || wrongSine.test(raw)) {
      return {
        code: 'product_formula_angle_contradiction',
        concept_id: activeStepId,
        expected_angle: expected[0],
        claimed_angle: degree,
      };
    }
  }
  return null;
}

export function parseDiagramListedAngles(diagramDesc) {
  const text = String(diagramDesc || '');
  const angles = [];
  const re = /\b(\d+(?:\.\d+)?)\s*°/gi;
  let match;
  while ((match = re.exec(text)) !== null) {
    const deg = Number(match[1]);
    if (Number.isFinite(deg)) angles.push(deg);
  }
  return angles;
}

function diagramHasObtuseAngle(diagramDesc) {
  return parseDiagramListedAngles(diagramDesc).some((deg) => deg > 90);
}

function extractAffirmedDegreeValues(text) {
  const values = [];
  const raw = String(text || '');
  let match;
  const re = new RegExp(DEGREE_VALUE_RE.source, 'gi');
  while ((match = re.exec(raw)) !== null) {
    const parsed = parseLocalizedFloat(match[1] || match[2]);
    if (parsed !== null) values.push(parsed);
  }
  return values;
}

function tutorTeachesSecondObtuseAngle(text, cart, locale = DEFAULT_LOCALE) {
  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  if (!diagramHasObtuseAngle(diagramDesc)) return null;

  const raw = String(text || '');
  if (negatesClaim(raw, 'obtuse angle')) return null;

  const affirmed = extractAffirmedDegreeValues(raw);
  const obtuseClaim = affirmed.find((deg) => deg > 90 && deg < 180);
  if (!obtuseClaim) return null;

  const teachesAngle = /\bangle\s+[A-Z](?:\s*[=≈]|(?:\s+is\s+|\s+≈\s+))/i.test(raw)
    || /\b[D-Z]\s*[=≈]\s*\d/i.test(raw)
    || tutorAffirmsPhrase(raw);
  if (!teachesAngle) return null;

  const listed = new Set(parseDiagramListedAngles(diagramDesc));
  if (listed.has(obtuseClaim)) return null;

  return {
    code: 'second_obtuse_angle',
    degree: obtuseClaim,
  };
}

function parseInverseSineRatios(text) {
  const ratios = [];
  const raw = String(text || '');
  let match;
  const re = new RegExp(INVERSE_SINE_RATIO_RE.source, 'gi');
  while ((match = re.exec(raw)) !== null) {
    const ratio = parseLocalizedFloat(match[1]);
    if (ratio !== null && ratio > 0 && ratio < 1) ratios.push(ratio);
  }
  return ratios;
}

function tutorInverseSineAngleConfusion(text, cart, locale = DEFAULT_LOCALE) {
  const raw = String(text || '');
  const ratios = parseInverseSineRatios(raw);
  if (!ratios.length) return null;
  if (!tutorAffirmsPhrase(raw) && !/\b(?:angle|D)\b/i.test(raw)) return null;

  const affirmed = extractAffirmedDegreeValues(raw);
  const numericValues = extractNumericValues(raw);
  const candidates = [...new Set([...affirmed, ...numericValues])];

  for (const ratio of ratios) {
    const expectedDeg = (Math.asin(ratio) * 180) / Math.PI;
    const reciprocalDeg = (1 / ratio) * (180 / Math.PI);
    const supplementaryDeg = 180 - expectedDeg;

    for (const value of candidates) {
      if (value <= 0 || value >= 180) continue;
      if (Math.abs(value - expectedDeg) <= 3) continue;

      if (Math.abs(value - reciprocalDeg) <= 4) {
        return {
          code: 'inverse_sine_reciprocal_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }

      if (value > 90 && Math.abs(value - supplementaryDeg) <= 3) {
        return {
          code: 'inverse_sine_obtuse_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }

      if (value > 90 && value > expectedDeg + 10) {
        return {
          code: 'inverse_sine_obtuse_confusion',
          ratio,
          affirmed: value,
          expected_deg: Number(expectedDeg.toFixed(2)),
        };
      }
    }
  }
  return null;
}

export function evaluateTutorClaims(text, {
  cart,
  activeStepId,
  session,
  studentMessage,
  locale = DEFAULT_LOCALE,
  enforcePromptFocus = true,
} = {}) {
  const failures = [];
  const raw = String(text || '');

  if (tutorReplyHasLatex(raw)) {
    failures.push({ code: 'latex_in_reply', severity: 'high' });
  }

  const volumeTeach = tutorTeachesVolumeConfusion(raw, cart);
  if (volumeTeach) failures.push(volumeTeach);

  const unsupportedHypotenuse = tutorMentionsUnsupportedHypotenuse(raw, cart, activeStepId, locale);
  if (unsupportedHypotenuse) {
    failures.push({ ...unsupportedHypotenuse, severity: 'critical' });
  }

  const hypotenuseAreaLeg = tutorTreatsHypotenuseAsAreaLeg(raw, cart, locale);
  if (hypotenuseAreaLeg) {
    failures.push({ ...hypotenuseAreaLeg, severity: 'critical' });
  }

  const quantityIdentity = tutorEquatesDistinctDeclaredQuantities(raw, cart, activeStepId, locale);
  if (quantityIdentity) {
    failures.push({ ...quantityIdentity, severity: 'critical' });
  }

  const invalidGeometryType = tutorUsesInvalidGeometryObjectType(raw);
  if (invalidGeometryType) {
    failures.push({ ...invalidGeometryType, severity: 'critical' });
  }

  const prematureMoveOn = tutorPrematurelyMovesOn(raw, session);
  if (prematureMoveOn) {
    failures.push({ ...prematureMoveOn, severity: 'critical' });
  }

  const diagramDesc = pick(cart?.diagram?.description, locale).value
    || pick(cart?.diagram?.description, DEFAULT_LOCALE).value
    || '';
  const angleConflict = tutorContradictsDiagramAngles(raw, diagramDesc);
  if (angleConflict) {
    failures.push({ ...angleConflict, severity: 'critical' });
  }

  const unsubmittedCompleteSolution = tutorRevealsUnsubmittedCompleteSolution(raw, cart, session, locale);
  if (unsubmittedCompleteSolution) {
    failures.push({ ...unsubmittedCompleteSolution, severity: 'critical' });
  }

  // A trigonometric ratio taken through a right angle is always false: sin(90)=1
  // would equate a leg with the hypotenuse. Observed live on s4q17 (Gemma 4).
  const rightAngleRatio = tutorRoutesRatioThroughRightAngle(raw, diagramDesc);
  if (rightAngleRatio) {
    failures.push({ ...rightAngleRatio, severity: 'critical' });
  }

  const oppositeSideConflict = tutorContradictsTargetAngleOppositeSide(raw, cart, locale);
  if (oppositeSideConflict) {
    failures.push({ ...oppositeSideConflict, severity: 'critical' });
  }

  const triangleOppositeConflict = tutorContradictsTriangleAngleOppositeSide(raw);
  if (triangleOppositeConflict) {
    failures.push({ ...triangleOppositeConflict, severity: 'critical' });
  }

  const sideValueMisconception = tutorTeachesListedSideValueMisconception(raw, cart, locale);
  if (sideValueMisconception) {
    failures.push({ ...sideValueMisconception, severity: 'critical' });
  }

  // normalizeUnicode owns Unicode math; this bounded LaTeX relation mapping
  // handles the same visible approximation emitted by local model replies.
  // There is no shared general LaTeX-to-math normalizer in the current runtime.
  const numericText = normalizeNumberWords(
    normalizeUnicode(raw).replace(/\\(?:approx|simeq)\b/giu, '≈'),
    locale,
  );
  const unsupportedResult = assertionClauses(quantityAssertionText(numericText)).some(clause => {
    const index = clause.indexOf(UNPARSED_NUMBER);
    return index >= 0 && !numericValueNegatedNear(clause, index)
      && /(?:=|≈|\b(?:is|are|equals?|gives?|got|est|sont|vaut|donne|font|obtenu))\s*(?:(?:exactly|about|approximately|environ|exactement)\s*)?$/iu.test(clause.slice(0, index));
  });
  if (unsupportedResult) failures.push({ code: 'unsupported_numeric_notation', severity: 'critical' });
  const prematureNumeric = tutorAffirmsUnlitNumericResult(numericText, cart, session, locale);
  if (prematureNumeric) {
    failures.push({ ...prematureNumeric, severity: 'critical' });
  }

  const declaredNumericContradiction = tutorContradictsDeclaredNumericResult(numericText, cart, locale);
  if (declaredNumericContradiction) {
    failures.push({ ...declaredNumericContradiction, severity: 'critical' });
  }

  const contradictedNumericPraise = tutorPraisesContradictedDeclaredResult(
    numericText,
    cart,
    session,
    studentMessage,
    locale,
  );
  if (contradictedNumericPraise) {
    failures.push({ ...contradictedNumericPraise, severity: 'critical' });
  }

  const typedQuantity = typedQuantityFailure(numericText, cart, activeStepId, session, studentMessage, locale);
  if (typedQuantity) failures.push({ ...typedQuantity, severity: 'critical' });

  const wrongNumeric = tutorClaimsWrongNumericForActiveConcept(numericText, cart, activeStepId, session, locale, studentMessage);
  if (wrongNumeric) {
    failures.push({ ...wrongNumeric, severity: 'critical' });
  }

  const wrongNumericPraise = tutorPraisesWrongActiveNumericAttempt(
    raw,
    cart,
    activeStepId,
    studentMessage,
    locale,
    session,
  );
  if (wrongNumericPraise) {
    failures.push({ ...wrongNumericPraise, severity: 'critical' });
  }

  const unverifiedNumericWork = tutorAffirmsUnverifiedNumericWork(raw, cart, session, studentMessage, locale);
  if (unverifiedNumericWork) {
    failures.push({ ...unverifiedNumericWork, severity: 'critical' });
  }

  const affirmedStudentMisconception = tutorAffirmsRecentStudentMisconception(
    raw,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
  );
  if (affirmedStudentMisconception) {
    failures.push({ ...affirmedStudentMisconception, severity: 'critical' });
  }

  const productAngle = tutorContradictsActiveProductFormulaAngle(raw, cart, activeStepId);
  if (productAngle) {
    failures.push({ ...productAngle, severity: 'critical' });
  }

  const inventedRange = tutorInventsContiguousNumericRange(raw, cart, locale);
  if (inventedRange) {
    failures.push({ ...inventedRange, severity: 'critical' });
  }
  const sourceGrouping = tutorMisrepresentsSourceGrouping(raw, cart, session, activeStepId, locale);
  if (sourceGrouping) failures.push({ ...sourceGrouping, severity: 'critical' });
  const declaredGrouping = resolveSourceGrouping(cart, session, activeStepId, raw, locale, studentMessage);
  if (declaredGrouping && !declaredGrouping.ok) {
    failures.push(...declaredGrouping.issues.map(issue => ({ ...issue, severity: 'critical' })));
  }
  const remainder = tutorMisrepresentsRemainder(raw, cart, session, activeStepId, studentMessage, locale);
  if (remainder) failures.push({ ...remainder, severity: 'critical' });

  const wrongAnswerExpression = tutorAffirmsWrongAnswerExpression(raw, cart, activeStepId, session, locale);
  if (wrongAnswerExpression) {
    failures.push({ ...wrongAnswerExpression, severity: 'critical' });
  }
  const wrongFactorClaim = tutorClaimsUnsupportedAlgebraicFactors(raw, cart);
  if (wrongFactorClaim) failures.push({ ...wrongFactorClaim, severity: 'critical' });

  const mcOption = tutorAffirmsWrongOrPrematureMcOption(raw, cart, activeStepId, session, locale);
  if (mcOption) {
    failures.push({ ...mcOption, severity: 'critical' });
  }

  const prematureAnswerChoice = tutorPromptsAnswerChoicesPrematurely(raw, cart, activeStepId, session);
  if (prematureAnswerChoice) {
    failures.push({ ...prematureAnswerChoice, severity: 'critical' });
  }

  const studentMove = classifyStudentMove(studentMessage, locale);
  const attempt = classifyStepAttempt(cart, activeStepId, studentMessage, locale, { session });
  const supportNeeded = Boolean(String(studentMessage || '').trim()) && studentMoveNeedsSupport(
    studentMove, attempt,
  );
  const promptBoundary = tutorViolatesPromptBoundary(raw, cart, activeStepId, session, locale, enforcePromptFocus, {
    needed: supportNeeded, studentMessage, studentMove, attempt,
  });
  if (promptBoundary) {
    failures.push({ ...promptBoundary, severity: 'critical' });
  }

  const repeatedRequest = tutorRepeatsAfterStudentComplaint(
    raw,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
  );
  if (repeatedRequest) {
    failures.push({ ...repeatedRequest, severity: 'critical' });
  }

  const prematureCancellation = tutorPromptsCancellationBeforeFactoring(raw, activeStepId, session);
  if (prematureCancellation) {
    failures.push({ ...prematureCancellation, severity: 'critical' });
  }

  const cosineLawFormulaChoice = tutorPromptsCosineLawFormulaChoice(raw, activeStepId, session);
  if (cosineLawFormulaChoice) {
    failures.push({ ...cosineLawFormulaChoice, severity: 'critical' });
  }

  const completedCosineSetup = tutorPromptsCompletedCosineSetup(raw, activeStepId, session);
  if (completedCosineSetup) {
    failures.push({ ...completedCosineSetup, severity: 'critical' });
  }

  const inverseCosineMicroStep = !supportNeeded && tutorPromptsInverseCosineMicroStep(raw, activeStepId, session);
  if (inverseCosineMicroStep) {
    failures.push({ ...inverseCosineMicroStep, severity: 'critical' });
  }

  // Asking about a cancellation subpart is not the same as redoing its earned
  // factoring prerequisites. Keep that distinction independent of question size.
  const completedFactoring = !supportNeeded && tutorPromptsCompletedFactoring(raw, cart, activeStepId, session);
  if (completedFactoring) {
    failures.push({ ...completedFactoring, severity: 'critical' });
  }

  const downstreamRational = tutorPromptsDownstreamRationalStep(raw, cart, activeStepId, session);
  if (downstreamRational) {
    failures.push({ ...downstreamRational, severity: 'critical' });
  }

  const downstreamSimplification = tutorPromptsDownstreamSimplificationStep(raw, activeStepId, session);
  if (downstreamSimplification) {
    failures.push({ ...downstreamSimplification, severity: 'critical' });
  }

  // An active algebra question may ask for an operation or a complete solution.
  // Granularity alone is not a safety failure; the math, focus, repetition and
  // disclosure checks remain authoritative for either teaching move.

  const blockedEvidenceReveal = tutorRevealsBlockedConceptEvidence(
    numericText,
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
    raw,
  );
  if (blockedEvidenceReveal) {
    failures.push({ ...blockedEvidenceReveal, severity: 'critical' });
  }

  const futureEvidenceReveal = tutorRevealsFutureConceptEvidence(raw, cart, activeStepId, session,
    studentMessage, locale);
  if (futureEvidenceReveal) {
    failures.push({ ...futureEvidenceReveal, severity: 'critical' });
  }

  const inverseSine = tutorInverseSineAngleConfusion(raw, cart, locale);
  if (inverseSine) {
    failures.push({ ...inverseSine, severity: 'critical' });
  }

  const secondObtuse = tutorTeachesSecondObtuseAngle(raw, cart, locale);
  if (secondObtuse) {
    failures.push({ ...secondObtuse, severity: 'critical' });
  }

  if (activeStepId) {
    const misconception = tutorTeachesListedMisconception(raw, cart, activeStepId, locale);
    if (misconception) {
      failures.push({ ...misconception, severity: 'critical' });
    }
  }

  return { allow: failures.length === 0, failures };
}
