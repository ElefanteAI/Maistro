import { evaluateTutorClaims } from './tutor-claim-guard.js';
import { isSingleRecoveryDirective } from './recovery-directive.js';
import { hasFalseNumericEquality } from './algebraic-equivalence.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';
import { quantityComparisonEvidence } from './quantity-comparison-evidence.js';
import { assessQuantityClaim, quantityAssertionText } from './quantity-claim-evidence.js';
import { keywordMatch } from './matching.js';
import { typedTeachingDeclarations } from './recovery-action.js';
import { assertionClauses } from './numeric-result-evidence.js';

export function tutorTeachesCubicVolume(text) {
  const re = /\b\d*\s*x\s*(?:\^3|³|\*\*3)\b/gi;
  for (const match of String(text || '').matchAll(re)) {
    const before = String(text).slice(Math.max(0, match.index - 24), match.index).toLowerCase();
    if (/\b(not|no|isn'?t|instead|rather than|unlike|avoid|wrong|degree)\s*$/.test(before)) continue;
    return true;
  }
  return false;
}
const VOLUME_THREE_FACTOR = /(?:base\s+area|aire\s+(?:de\s+la\s+)?base).{0,80}(?:\d|x|\().{0,20}(?:×|\*|x).{0,20}(?:\d|x|\().{0,20}(?:×|\*|x)/i;
const SURFACE_AREA_FORMULA_RE = /\bsurface\s+(?:total\s+)?area|2\s*[×*]?\s*\(\s*base\s+area\s*\)|2\s*[\(×*·]?\s*base\s+area\s*\+|base\s+perimeter|périmètre.*hauteur|perimeter.*height/i;

function teachesSurfaceAreaFormula(text) {
  const raw = String(text || '').toLowerCase();
  return /\bsurface\s+area\b|\baire\s+totale\b/.test(raw)
    && /\bbase\s+area\b|\baire\s+(?:de\s+la\s+)?base\b/.test(raw)
    && /\bbase\s+perimeter\b|\bperimeter\b/.test(raw);
}
const TEMPLATE_EMPTY = /\b(?:perimeter|périmètre)\s*=\s*2\s*\+\s*2\b/i;
const INCOMPLETE_TUTOR_PLACEHOLDER = /\[(?:value|answer|result|number|quantity)\s+to\s+(?:compute|calculate|find|work\s+out)\]|\b(?:TODO|TBD|PLACEHOLDER|INSERT\s+(?:VALUE|ANSWER|RESULT))\b/i;
const POLICY_REFUSAL = /\b(cannot create content|includes profanity|content policy|inappropriate language)\b/i;
const STUDENT_CONTRACT_FORBIDDEN = /\b(?:concept(?:[_\s-]+(?:ids?|eval|states?|graph|nodes?))|unlocked|lit|blocked|active_step|step_id|pedagogy_source|graph-advanced|progress_ack|guard\s+codes?|guard_reject|maestro\s+guard|wrong\s+mc\s+option\s+affirmation|premature\s+downstream\s+prompt|unfocused\s+active\s+step\s+prompt|prompt\s+boundary|misconception\s+key|numeric\s+attempt|student\s+contract|under\s+development)\b|mastered\s+all|unlocked\s+all/i;
// Empty stock replies are not teaching. The same words inside a substantive
// reply are framing; mathematical focus and claims are validated separately.
const STUDENT_CONTRACT_GENERIC = /^\s*(?:next focus|let'?s?\s+move on|good job on that)[.!?\s]*$/i;
const DIVISION_WORD_CLAIM = /\b(?:dividing|divide)\s+(\d+(?:[.,]\d+)?)\s+by\s+(\d+(?:[.,]\d+)?)[^.!?]{0,80}?\b(?:is|equals?|gives?|makes?|=)\s+(?:indeed\s+)?(\d+(?:[.,]\d+)?)\b/gi;
const NUMERIC_COMPLETION_REQUEST = /\b(?:what (?:numeric(?:al)? |decimal )?(?:number|value) (?:do|did|will|would|can|should) (?:you )?(?:get|obtain|find)|what does.{0,40}equal|how (?:long|large|much) (?:is|are)|(?:compute|calculate|evaluate|work out) (?:it|this|that|the (?:numeric(?:al)? |decimal )?(?:value|result))|quelle? valeur num[ée]rique.{0,30}(?:obtiens|obtenez|trouves?|trouvez)|quel nombre.{0,30}(?:obtiens|obtenez|trouves?|trouvez))\b/i;

const COMPARISON_ASSERTION = /\b(?:same|equal|identical|different|unequal|less than|greater than|not equal|not the same|not identical|différent(?:e|s|es)?|égal(?:e|aux|es)?|identique(?:s)?|inférieur(?:e|s|es)?|supérieur(?:e|s|es)?)\b|(?<![\p{L}\p{N}])[-+]?\d+(?:[.,]\d+)?\s*(?:≠|!=|<=|>=|≤|≥|<|>)\s*[-+]?\d+(?:[.,]\d+)?/iu;
// The right operand must admit multi-digit and decimal values: the retained
// Q1 failure "the range was 1010 - 10 = 1000" was invisible to this gate when
// only a single digit could follow the operator.
const ARITHMETIC_ASSERTION = /(?:\d|\))\s*(?:[+*/×÷]|[-−–]|\b(?:plus|minus|times|divided\s+by|moins|fois|divis(?:e|é)\s+par)\b)\s*(?:\d+(?:[.,]\d+)?|\()\s*(?:=|≈|~|\b(?:is|equals?|gives?|makes?|est|vaut|donne)\b)/iu;

function hasAlias(text, aliases = []) {
  const scoped = String(text || '').replace(/\binterquartile\s+range\b|\bécart\s+interquartile\b/giu, 'IQR');
  return aliases.some(alias => keywordMatch(scoped, alias));
}

function isNeutralLearnerAttribution(text, following = '') {
  const raw = `${String(text || '')} ${String(following || '')}`;
  const attributed = /\b(?:you|the\s+learner|the\s+student|learner|student)\s+(?:wrote|said|entered|claimed|answered|reported|calculated|got|thought|think|believe|believed)\b/iu.test(raw);
  if (!attributed) return false;
  return !/\b(?:you\s+are|you['’]re|that\s+is|that['’]s|it\s+is|it['’]s)\s+(?:indeed\s+)?(?:correct|right|valid|true|accurate)\b/iu.test(raw);
}

function tutorContradictsTypedNumericClaims(text, cart, locale) {
  const assertionText = quantityAssertionText(text);
  if (!assertionText.trim()) return null;
  const clauses = assertionClauses(assertionText);
  const checkedClauses = clauses.filter((clause, index) => !isNeutralLearnerAttribution(clause, clauses[index + 1]));
  const checkedText = checkedClauses.join('\n');
  if (!checkedText.trim()) return null;

  for (const [conceptId, node] of Object.entries(cart?.concepts || {})) {
    const rows = typedTeachingDeclarations(node, locale);
    const arithmeticRows = rows.filter(row => row.declarationType === 'arithmetic_relation'
      && row.comparison && Array.isArray(row.comparison.operands));
    for (const row of arithmeticRows) {
      const spec = {
        type: 'arithmetic_relation',
        operator: row.comparison.operator,
        operands: row.comparison.operands,
        result: row.comparison.result,
        tolerance: row.tolerance,
        operand_tolerance: row.comparison.operand_tolerance,
        context_aliases: row.contextAliases || row.aliases,
      };
      for (const clause of checkedClauses) {
        if (!hasAlias(clause, spec.context_aliases) || !ARITHMETIC_ASSERTION.test(clause)) continue;
        if (!arithmeticRelationEvidence(clause, spec)) {
          return { code: 'wrong_source_numeric_claim', concept_id: conceptId,
            evidence_type: row.declarationType, severity: 'critical' };
        }
      }
      for (const clause of checkedClauses) {
        if (!hasAlias(clause, row.aliases)) continue;
        const claim = assessQuantityClaim(clause, {
          aliases: row.aliases, expected: row.expected, tolerance: row.tolerance,
        });
        if (claim.found && !claim.valid) {
          return { code: 'wrong_source_numeric_claim', concept_id: conceptId,
            evidence_type: row.declarationType, severity: 'critical' };
        }
      }
    }

    const comparisonRows = rows.filter(row => row.declarationType === 'quantity_comparison' && row.comparison);
    if (!comparisonRows.length) continue;
    const row = comparisonRows[0];
    const comparison = row.comparison;
    const leftValue = assessQuantityClaim(checkedText, comparison.left);
    const rightValue = assessQuantityClaim(checkedText, comparison.right);
    if ((leftValue.found && !leftValue.valid) || (rightValue.found && !rightValue.valid)) {
      return { code: 'wrong_source_numeric_claim', concept_id: conceptId,
        evidence_type: 'quantity_comparison', severity: 'critical' };
    }

    const relationAsserted = COMPARISON_ASSERTION.test(checkedText);
    const namesBoth = hasAlias(checkedText, comparison.left.aliases)
      && hasAlias(checkedText, comparison.right.aliases);
    const spec = { type: 'quantity_comparison', ...comparison };
    if (relationAsserted && namesBoth && !quantityComparisonEvidence(checkedText, spec)) {
      return { code: 'wrong_source_numeric_claim', concept_id: conceptId,
        evidence_type: 'quantity_comparison', severity: 'critical' };
    }
  }
  return null;
}

export function hasFalseArithmetic(text, locale = 'en') {
  // Preserve ownership of the existing spoken division grammar before the
  // symbolic parser runs: its denominator is not the left side of an equality.
  let falseSpokenClaim = false;
  const normalized = String(text || '').replace(/\*\*/g, '')
    .replace(DIVISION_WORD_CLAIM, (_, left, right, answer) => {
      const equation = `${left} / ${right} = ${answer}`;
      falseSpokenClaim ||= hasFalseNumericEquality(equation, 0.01, locale);
      return equation;
    });
  return falseSpokenClaim || hasFalseNumericEquality(normalized, 0.01, locale);
}

/** Whether this delivery owes the student a next prompt. A tutor answering an
 * explicit open concern may finish with a clear explanation; requiring a new
 * question there can reject the answer and replace it with false uncertainty. */
export function tutorReplyRequiresActiveQuestion({
  lessonComplete = false,
  authoredExplanationSelected = false,
  completeReply = false,
  openConcernTurn = false,
} = {}) {
  return !lessonComplete && !authoredExplanationSelected && !completeReply && !openConcernTurn;
}

export function evaluateTutorReply(text, {
  cart,
  activeStepId,
  session,
  studentMessage,
  requireActiveQuestion = false,
  locale = 'en',
  enforcePromptFocus = true,
} = {}) {
  const raw = String(text || '');
  const failures = [];

  if (!raw.trim()) failures.push({ code: 'empty_tutor_reply', severity: 'critical' });

  if (POLICY_REFUSAL.test(raw)) {
    failures.push({ code: 'policy_refusal', severity: 'critical' });
  }

  if (TEMPLATE_EMPTY.test(raw)) {
    failures.push({ code: 'template_empty', severity: 'high' });
  }
  if (INCOMPLETE_TUTOR_PLACEHOLDER.test(raw)) {
    failures.push({ code: 'incomplete_tutor_placeholder', severity: 'critical' });
  }
  if (STUDENT_CONTRACT_FORBIDDEN.test(raw)) {
    failures.push({ code: 'student_contract_internal_language', severity: 'critical' });
  }
  const groups = cart?.concepts?.[activeStepId]?.prompt_boundary?.required_term_groups;
  const alternativeGroups = [...(groups?.en || []), ...(groups?.fr || [])];
  if (alternativeGroups.some(group => group.length > 1 && raw.includes(`[${group.join(' / ')}]`))
    || /\b(?:premastery reply|active step|step vocabulary|required term groups)\b/i.test(raw)) {
    failures.push({ code: 'student_contract_internal_language', severity: 'critical' });
  }
  if (STUDENT_CONTRACT_GENERIC.test(raw)) {
    failures.push({ code: 'student_contract_generic_fallback', severity: 'high' });
  }
  // A reply must make exactly one clear request of the learner. It need not be
  // phrased as a question: "Write cos(55°) = AB/86 and compute AB." is a single,
  // unambiguous teaching directive. Requiring a literal '?' rejected authored,
  // source-grounded imperative scaffolds (s4q17 finds_ab, sets_angle_d_sine_law,
  // finds_angle_d, finds_bd, finds_height), which left the fallback ladder with
  // no legal option and produced contained 503s for students asking for help.
  //
  // Uses the same shared predicate as the recovery ladder so the two cannot drift.
  if (requireActiveQuestion && !/[?？]/.test(raw) && !isSingleRecoveryDirective(raw, locale)) {
    failures.push({ code: 'premastery_reply_without_question', severity: 'critical' });
  }
  if (hasFalseArithmetic(raw, locale)) {
    failures.push({ code: 'student_contract_bad_arithmetic', severity: 'critical' });
  }

  const wrongSourceNumericClaim = tutorContradictsTypedNumericClaims(raw, cart, locale);
  if (wrongSourceNumericClaim) failures.push(wrongSourceNumericClaim);

  const qType = String(cart?.question_type || '').toLowerCase();
  const isGeometry = qType === 'geometry';
  const isSurfaceAreaStep = /base.?area|aire.*base|surface.?area|aire.?totale/i.test(activeStepId || '')
    || /base.?area|aire.*base/i.test(raw);

  if (isGeometry && isSurfaceAreaStep && tutorTeachesCubicVolume(raw)) {
    failures.push({ code: 'answer_shape_degree_mismatch', severity: 'critical' });
  }

  if (isGeometry && VOLUME_THREE_FACTOR.test(raw) && !SURFACE_AREA_FORMULA_RE.test(raw) && !teachesSurfaceAreaFormula(raw)) {
    failures.push({ code: 'volume_as_base_area', severity: 'critical' });
  }

  const claimGuard = evaluateTutorClaims(raw, {
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
    enforcePromptFocus,
  });
  if (!claimGuard.allow) {
    failures.push(...claimGuard.failures);
  }

  return {
    allow: failures.length === 0,
    failures,
  };
}
