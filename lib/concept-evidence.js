import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch, numericValueMatch, extractNumericValues, leakagePhraseMatch } from './matching.js';
import { compactForHygiene } from './evidence-hygiene.js';
import { sineLawProductEvidence, sineLawVerbalRelationshipEvidence } from './proportion-evidence.js';
import { shouldSkipNumericMismatch } from './numeric-mismatch-policy.js';
import { classifyStudentMove } from './student-move-classifier.js';
import { assessQuantityClaim } from './quantity-claim-evidence.js';
import {
  inverseTrigResultEvidence,
  normalizeLearnerMathNotation,
  explicitNumericExpressionIsResult,
  numericValueIsResult,
  numericResultAssertionStatus,
  assertionClauses,
} from './numeric-result-evidence.js';
import {
  matchesStructuralEvidence,
  matchesStructuralNumericEvidence,
  matchesStructuralSetup,
  hasResultBearingValidation,
  evidenceValidationSpecs,
} from './evidence-validator-registry.js';

const ANSWER_CONCEPT_RE = /identifies_answer|selects_answer|final_answer|choose_answer/i;

function contradictedAngleVertexClaim(node, text, locale) {
  const authored = [locale, DEFAULT_LOCALE, 'en', 'fr'].flatMap(language =>
    pickArray(node?.evidence_keywords, language).value || []);
  const raw = String(text || '');
  const claims = raw.matchAll(/(?:∠|∢|\\angle\s*)\s*([A-Z])([A-Z])([A-Z])\s*(?:(?:is|sits|lies|located)\s+(?:at|in)|(?:est|se\s+trouve)\s+(?:au\s+sommet|au\s+point))\s*([A-Z])\b/giu);
  for (const match of claims) {
    const [, first, vertex, last, statedVertex] = match;
    const label = `angle ${first}${vertex}${last}`;
    if (vertex.toUpperCase() !== statedVertex.toUpperCase()
      && authored.some(keyword => keywordMatch(label, keyword))) return true;
  }
  return false;
}

function learnerProposedEquationFromQuestion(text) {
  const raw = String(text || '').trim();
  if (!/[?？]\s*$/u.test(raw)) return '';
  const candidate = raw.replace(/[?？]\s*$/u, '').trim();
  if (!/^(?:ok(?:ay)?\s+so|so|then|i\s+think|i\s+guess|i\s+got|my\s+equation\s+is)\b/iu.test(candidate)
    || !/[=≈]/u.test(candidate)) return '';
  return candidate;
}

function authoredScalarMappingPatternMatch(node, text, patternMatch) {
  if (!patternMatch || !node?.validation_pattern) return false;
  const equations = assertionClauses(text, { includeQuestions: true })
    .filter(clause => /[=≈]/u.test(clause));
  return equations.length >= 3 && equations.every(clause => (
    /^\s*[a-z]\s*[=≈]\s*-?\d+(?:[.,]\d+)?\s*(?:cm|m)?\s*$/iu.test(clause)
  ));
}

export function isAnswerConceptId(conceptId) {
  return ANSWER_CONCEPT_RE.test(String(conceptId || ''));
}

/** Strip MC option prefix from cartridge final_answer (e.g. "B) 10x² + 18x + 4"). */
export function extractFinalAnswerExpression(cart, locale = DEFAULT_LOCALE) {
  const raw = pick(cart?.final_answer, locale).value
    || pick(cart?.final_answer, 'en').value
    || '';
  return String(raw)
    .replace(/^(?:option|answer|choice|choix|réponse|reponse)?\s*[abcd]\)\s*/i, '')
    .trim();
}

/** MC polynomial attempt at answer step: match, wrong shape, or none. */
export function classifyMcPolynomialAttempt(cart, studentMsg, locale = DEFAULT_LOCALE) {
  if (studentMatchesFinalAnswer(cart, studentMsg, locale)) return 'match';
  const msg = compactForHygiene(studentMsg);
  if (/10x/.test(msg) && /x2|x\^2/.test(msg)) return 'wrong';
  return 'none';
}

function answerConceptNode(cart) {
  for (const [id, node] of Object.entries(cart?.concepts || {})) {
    if (isAnswerConceptId(id)) return node;
  }
  return null;
}

function answerCandidatePhraseIsUseful(phrase) {
  const text = String(phrase || '').trim();
  if (text.length < 2) return false;
  if (/^(?:the answer simplifies to|la réponse se simplifie à)$/i.test(text)) return false;
  return /\b(?:answer|option|choice|letter|réponse|reponse|choix)\s+[a-d]\b/i.test(text)
    || /[()\/=+\-−²^]/.test(text)
    || /\b(?:over|sur|plus)\b/i.test(text);
}

function finalAnswerCandidatePhrases(cart, locale = DEFAULT_LOCALE) {
  const phrases = new Set();
  const raw = pick(cart?.final_answer, locale).value
    || pick(cart?.final_answer, 'en').value
    || '';
  const expr = extractFinalAnswerExpression(cart, locale);
  if (expr) phrases.add(expr);
  if (/^\s*[a-d]\s*$/i.test(String(raw))) phrases.add(String(raw).trim());

  const answerNode = answerConceptNode(cart);
  for (const loc of [locale, 'en']) {
    const description = pick(answerNode?.description, loc).value || '';
    const afterColon = description.includes(':')
      ? description.split(':').slice(1).join(':').trim()
      : '';
    if (afterColon) phrases.add(afterColon);
    for (const phrase of pickArray(cart?.guardrails?.leakage_patterns, loc).value || []) {
      phrases.add(phrase);
    }
  }

  return [...phrases].filter(answerCandidatePhraseIsUseful);
}

function optionLetterAnswerMatch(message, letter) {
  const text = String(message || '').toLowerCase();
  const value = String(letter || '').toLowerCase();
  if (!/^[a-d]$/.test(value)) return false;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const contextual = [
    `(?:answer|option|choice|letter|réponse|reponse|choix)\\s+${escaped}`,
    `(?:has\\s+to\\s+be|must\\s+be|should\\s+be|would\\s+be|is)\\s+${escaped}(?=\\s*(?:[.!?,;:]|$))`,
    `(?:it'?s|it\\s+is|its|that'?s|that\\s+is|this\\s+is)\\s+(?:definitely\\s+|probably\\s+|clearly\\s+|surely\\s+|obviously\\s+)?${escaped}(?=\\s*(?:then\\b|[.!?,;:]|$))`,
    `${escaped}\\s+(?:is|seems|looks)\\s+(?:correct|right|true|the\\s+one|the\\s+answer)`,
    `${escaped}\\s+(?:because|since)`,
    `${escaped}\\s+(?:obviously|clearly)`,
  ];
  return contextual.some((source) => {
    try {
      return new RegExp(`(?<![a-z0-9])${source}(?![a-z0-9])`, 'i').test(text);
    } catch {
      return false;
    }
  }) || (
    text.length <= 80
    && !/[()\/=+\-−²^]/.test(text)
    && new RegExp(`(?:^|[.!?]\\s*)${escaped}\\s*(?:[.!?]+|$)`, 'i').test(text)
  );
}

const OPTION_AFFIRMATION_PATTERNS = [
  /\b(?:answer|option|choice|letter)\s+(?:is\s+|would\s+be\s+|should\s+be\s+|has\s+to\s+be\s+|must\s+be\s+)?([a-d])\b/i,
  /\b(?:pick|choose|chose|select|selected|go\s+with|going\s+with|went\s+with)\s+([a-d])\b/i,
  /\b(?:it'?s|it\s+is|its|that'?s|that\s+is|this\s+is)\s+(?:definitely\s+|probably\s+|clearly\s+|surely\s+|obviously\s+)?([a-d])(?=\s*(?:[.!?,;:]|$))/i,
  /\b([a-d])\s+(?:is|seems|looks|matches|fits|works)\s+(?:correct|right|true|best|the\s+one|the\s+answer)\b/i,
  /\b([a-d])\s*[?!.]?\s*(?:because|since|cause|cuz)\b/i,
  /\bso\s+(?:it'?s|it\s+is|the\s+answer\s+is|option\s+|choice\s+)?([a-d])\b/i,
];

function optionNegatedNear(text, index) {
  const raw = String(text || '');
  // Negation belongs to the option's own assertion, not an adjacent question
  // about the teaching method. Preserve decimal points within mathematics.
  const boundaries = [...raw.matchAll(/[!?;\n]|,(?!\d)|\.(?!\d)|(?<!\d)\./gu)].map(match => match.index);
  const start = (boundaries.filter(value => value < index).at(-1) ?? -1) + 1;
  const end = boundaries.find(value => value >= index) ?? raw.length;
  const before = raw.slice(Math.max(start, index - 50), index).toLowerCase();
  const after = raw.slice(index, Math.min(end, index + 90)).toLowerCase();
  // An immediately following declarative reference can reject that choice
  // ("That is wrong"). A new interrogative about a method cannot.
  const rejectionReference = raw.slice(end + 1).match(
    /^\s*(?:(?:but|however)\s+)?(?:wait[,\s]+)?(?:that|this|it)\s+(?:is|was|seems?|feels?|doesn'?t|does\s+not|isn'?t|wasn'?t)\b[^.!?\n]{0,90}/i,
  )?.[0].toLowerCase() || '';
  return /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error)\b/.test(before)
    || /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error)\b/.test(after)
    || /\b(?:not|no|isn'?t|doesn'?t|wrong|incorrect|mistake|error)\b/.test(rejectionReference);
}

function optionLetterIsAngleMeasure(text, match) {
  const raw = String(text || '');
  const letter = String(match?.[1] || '');
  if (!letter) return false;
  const letterIndex = match.index + match[0].lastIndexOf(letter);
  const before = raw.slice(Math.max(0, letterIndex - 45), letterIndex);
  if (/\b(?:answer|option|choice|letter)\s+(?:(?:is|would\s+be|should\s+be|must\s+be|has\s+to\s+be)\s+)?$/iu.test(before)) {
    return false;
  }
  const after = raw.slice(letterIndex + letter.length);
  return /^\s*(?:is\s+)?(?:(?:like|about|around|approximately|approx\.?|≈|=)\s*)?[-−]?\d+(?:[.,]\d+)?\s*(?:degrees?|deg\.?|°)(?=$|[\W_])/iu.test(after);
}

export function affirmedMcOptionLetters(text) {
  const raw = String(text || '');
  const letters = [];
  for (const pattern of OPTION_AFFIRMATION_PATTERNS) {
    const re = new RegExp(pattern.source, 'gi');
    let match;
    while ((match = re.exec(raw)) !== null) {
      const letter = String(match[1] || '').toUpperCase();
      if (!/[A-D]/.test(letter)) continue;
      if (optionNegatedNear(raw, match.index)) continue;
      if (optionLetterIsAngleMeasure(raw, match)) continue;
      letters.push({ letter, index: match.index });
    }
  }
  return letters.sort((a, b) => a.index - b.index);
}

function messageContradictsFinalOption(message, letter) {
  const correct = String(letter || '').toUpperCase();
  if (!/^[A-D]$/.test(correct)) return false;
  const raw = String(message || '');
  const escaped = correct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const correctMentions = [
    new RegExp(`\\b(?:answer|option|choice|letter)\\s+${escaped}\\b`, 'gi'),
    new RegExp(`\\b${escaped}\\s+(?:is|seems|looks|matches|fits|works)\\b`, 'gi'),
  ];
  for (const re of correctMentions) {
    let match;
    while ((match = re.exec(raw)) !== null) {
      if (optionNegatedNear(raw, match.index)) return true;
    }
  }
  const affirmed = affirmedMcOptionLetters(raw);
  if (!affirmed.length) return false;
  return affirmed[affirmed.length - 1].letter !== correct;
}

export function finalAnswerLetter(cart, locale = DEFAULT_LOCALE) {
  const raw = pick(cart?.final_answer, locale).value
    || pick(cart?.final_answer, 'en').value
    || '';
  return String(raw).match(/(?:^|[\s(])([abcd])\)/i)?.[1]
    || String(raw).match(/\boption\s+([abcd])\b/i)?.[1]
    || String(raw).match(/^\s*([abcd])\s*$/i)?.[1]
    || null;
}

export function messageContradictsCartFinalOption(cart, studentMsg, locale = DEFAULT_LOCALE) {
  const letter = finalAnswerLetter(cart, locale);
  return letter ? messageContradictsFinalOption(studentMsg, letter) : false;
}

/** Student stated the cartridge final answer (expression or option label). */
export function studentMatchesFinalAnswer(cart, studentMsg, locale = DEFAULT_LOCALE) {
  const raw = pick(cart?.final_answer, locale).value
    || pick(cart?.final_answer, 'en').value
    || '';
  const letter = finalAnswerLetter(cart, locale);
  if (letter && messageContradictsFinalOption(studentMsg, letter)) return false;

  for (const phrase of finalAnswerCandidatePhrases(cart, locale)) {
    if (leakagePhraseMatch(studentMsg, phrase) || keywordMatch(studentMsg, phrase)) return true;
  }
  if (letter && optionLetterAnswerMatch(studentMsg, letter)) return true;
  // An explicit later selection supersedes an earlier one in the same turn.
  // The contradiction check above has already rejected a later wrong choice.
  if (letter && affirmedMcOptionLetters(studentMsg).at(-1)?.letter === letter.toUpperCase()) return true;
  return false;
}

/**
 * Reconcile what the learner has actually produced before any answer-step feedback or
 * recovery is selected. Reuses the existing option-ownership helpers above; it grants no
 * mastery and never assumes the learner's numbers are correct.
 *
 * Kinds:
 *   confirm        — the stated option or result is the correct one.
 *   option_mismatch— the learner's own stated result is the correct one but the named
 *                    option does not match it; the mismatch is named from their values.
 *   error_support  — a wrong or ungrounded answer: address the actual error by returning
 *                    to the prerequisite the answer depends on.
 *   clarify        — no usable evidence yet: ask one specific question.
 */
export function reconcileAnswerStepEvidence({ cart, message, session = {}, locale = DEFAULT_LOCALE } = {}) {
  const concepts = cart?.concepts || {};
  const answerId = Object.keys(concepts).find(id => isAnswerConceptId(id)) || null;
  if (!answerId) return { kind: 'clarify', answerId: null, detail: {} };
  const answerNode = concepts[answerId] || {};
  const correctLetter = finalAnswerLetter(cart, locale);
  const stated = affirmedMcOptionLetters(message);
  const statedOption = stated.length ? String(stated[stated.length - 1].letter || '').toUpperCase() : '';
  const statesCorrectResult = studentMatchesFinalAnswer(cart, message, locale);
  const contradicts = messageContradictsCartFinalOption(cart, message, locale);

  // The prerequisite the answer depends on owns the learner's result. Reuse its normal
  // evidence contract: many valid results are symbolic or ordered, so requiring a numeric
  // `expected` made option-mismatch recovery unreachable outside numeric cartridges.
  // A declared wrong result must remain an error even when a broad legacy keyword also
  // appears in the sentence (for example, "my order is 3, 1, 2").
  const prerequisiteId = (answerNode.depends_on || [])[0] || null;
  const prerequisite = concepts[prerequisiteId] || null;
  const comparableSequence = value => compactForHygiene(value)
    .replace(/\b(?:and|then|et|puis)\b/g, '')
    .replace(/\s*,\s*/g, ',');
  const compactMessage = comparableSequence(message);
  const statesDeclaredPrerequisiteMisconception = Object.keys(prerequisite?.misconceptions || {})
    .some(wrong => {
      const compactWrong = comparableSequence(wrong);
      return keywordMatch(message, wrong)
        || leakagePhraseMatch(message, wrong)
        || (compactWrong.length >= 3 && compactMessage.includes(compactWrong));
    });
  const prerequisiteAlreadyMastered = session?.conceptStates?.[prerequisiteId] === 'LIT';
  const statesPrerequisiteResult = Boolean(
    prerequisiteId
    && prerequisite
    && !statesDeclaredPrerequisiteMisconception
    && (prerequisiteAlreadyMastered || conceptHasEvidence(prerequisite, message, locale, {
      cart,
      conceptId: prerequisiteId,
      allowBareActiveNumeric: true,
    })),
  );

  const detail = { answerId, correctLetter, statedOption, statesCorrectResult, prerequisiteId, statesPrerequisiteResult };
  if (statesCorrectResult && !contradicts) return { kind: 'confirm', ...detail };
  if (statesPrerequisiteResult && contradicts) return { kind: 'option_mismatch', ...detail };
  if (statedOption || contradicts) return { kind: 'error_support', ...detail };
  return { kind: 'clarify', ...detail };
}

function numericValidationContext(node, locale = DEFAULT_LOCALE) {
  if (!node?.numeric_validation) return {};
  return {
    required_keywords: Array.from(new Set([
      ...pickArray(node.numeric_validation.required_keywords, locale).value,
      ...pickArray(node.numeric_validation.required_keywords, 'en').value,
    ])),
    required_keyword_groups: node.numeric_validation.required_keyword_groups || [],
  };
}

export function evidenceRequiresNumeric(node) {
  if (node?.evidence_requires_numeric === true) return true;
  if (node?.evidence_requires_numeric === false) return false;
  if (hasResultBearingValidation(node)) return true;
  // A declared expected value is the mastery contract. Keywords can still
  // route teaching, but they cannot replace the result itself.
  return Boolean(node?.numeric_validation);
}

export function activeBareNumericEvidence(node, studentMsg) {
  const validation = node?.numeric_validation;
  if (!validation || (validation.required_keyword_groups || []).length > 0) return false;

  const raw = String(studentMsg || '').trim();
  const values = extractNumericValues(raw);
  if (values.length !== 1) return false;

  const expected = Number(validation.expected);
  const tolerance = Number(validation.tolerance ?? 0);
  if (!Number.isFinite(expected) || !Number.isFinite(tolerance)) return false;
  if (Math.abs(values[0] - expected) > tolerance) return false;
  if (findRejectBandMatch(validation, raw)) return false;

  const residue = raw
    .replace(/[-+]?\d+(?:[.,]\d+)?/g, ' ')
    .replace(/\b(?:the\s+)?answer\s+is\b|\bit(?:'s|\s+is)\b|\bequals?\b/gi, ' ')
    .replace(/[=≈~:;,.!?()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return residue === '';
}

function proportionEvidenceMatch(node, studentMsg) {
  return matchesStructuralEvidence(node, studentMsg, { requiresNumeric: evidenceRequiresNumeric(node) });
}

function activeBareDeclaredEvidence(node, studentMsg) {
  const raw = String(studentMsg || '').trim().replace(/[.!]$/, '').replace(/,(?=\d)/g, '.');
  if (!/^[\d.\s()+\-*/^]+$/.test(raw)) return false;
  return node.evidence_validations.some(spec => {
    if (spec.required_form) return false;
    if (spec.type === 'quantity_claims' && spec.claims?.length === 1) {
      const alias = spec.claims[0].aliases?.[0];
      return Boolean(alias && matchesStructuralEvidence(
        { evidence_validations: [spec] },
        `${alias}=${raw}`,
      ));
    }
    if (spec.type !== 'equation_equivalence') return false;
    const solved = String(spec.expected || '').match(/^\s*([a-z])\s*=\s*([\d.\s()+\-*/^]+)$/i);
    return Boolean(solved && matchesStructuralEvidence({ evidence_validations: [spec] }, `${solved[1]}=${raw}`));
  });
}

export function hasProportionSetupEvidence(node, studentMsg) {
  return matchesStructuralSetup(node, studentMsg);
}

function conceptDependsOn(cart, conceptId, ancestorId, seen = new Set()) {
  if (conceptId === ancestorId) return true;
  if (seen.has(conceptId)) return false;
  seen.add(conceptId);
  const deps = cart?.concepts?.[conceptId]?.depends_on || [];
  return deps.some(dep => conceptDependsOn(cart, dep, ancestorId, seen));
}

export function findDownstreamProportionSetupConcept(cart, targetId, studentMsg) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const targetIdx = order.indexOf(targetId);
  if (targetIdx < 0) return null;
  for (let i = targetIdx + 1; i < order.length; i++) {
    const id = order[i];
    if (!conceptDependsOn(cart, id, targetId)) continue;
    const node = cart.concepts?.[id];
    if (proportionEvidenceMatch(node, studentMsg)) return id;
  }
  return null;
}

function valueInRejectBand(value, bands) {
  return bands.some((band) => {
    const min = Number(band.min);
    const max = Number(band.max);
    return Number.isFinite(min) && Number.isFinite(max) && value >= min && value <= max;
  });
}

function studentClaimsSinDValue(studentMsg, value) {
  const compact = String(studentMsg ?? '').toLowerCase().replace(/\s+/g, ' ');
  const num = String(value);
  if (!/\bsin\s*\(\s*d\s*\)|\bsin\s*d\b/.test(compact)) return false;
  const beforeAlso = compact.split(/\bbut\s+also\b/i)[0] || compact;
  const sinDPattern = new RegExp(
    `sin\\s*\\(\\s*d\\s*\\)\\s*(?:=|is|≈|~)?\\s*${num.replace('.', '\\.')}\\b`,
    'i',
  );
  if (sinDPattern.test(beforeAlso)) return true;
  return beforeAlso.includes(`sin(d)=${num}`) || beforeAlso.includes(`sin(d) = ${num}`);
}

function resolveLocalizedFeedback(field, locale, fallback = null) {
  if (typeof field === 'string' && field) return field;
  const picked = pickArray(field, locale).value;
  if (picked.length > 0) return picked.join(' ');
  if (field && typeof field === 'object') {
    const localized = pick(field, locale).value;
    if (localized) return localized;
    if (typeof field.en === 'string' && field.en) return field.en;
  }
  return fallback;
}

function findRejectBandMatch(numericValidation, studentMsg, locale = DEFAULT_LOCALE) {
  if (!numericValidation?.reject_bands) return null;
  const values = extractNumericValues(studentMsg);
  if (!values.length) return null;
  const expected = Number(numericValidation.expected);
  const tolerance = Number(numericValidation.tolerance ?? 0);
  const bands = Array.isArray(numericValidation.reject_bands) ? numericValidation.reject_bands : [];
  if (Number.isFinite(expected) && Number.isFinite(tolerance)) {
    const hasCleanExpectedMatch = values.some(
      (value) => Math.abs(value - expected) <= tolerance && !valueInRejectBand(value, bands),
    );
    const claimsRejectBandTarget = values.some(
      (value) => valueInRejectBand(value, bands) && studentClaimsSinDValue(studentMsg, value),
    );
    if (hasCleanExpectedMatch && !claimsRejectBandTarget) return null;
  }
  const orderedBands = [...bands].sort((a, b) => {
    const widthA = Number(a.max) - Number(a.min);
    const widthB = Number(b.max) - Number(b.min);
    if (!Number.isFinite(widthA) || !Number.isFinite(widthB)) return 0;
    return widthA - widthB;
  });
  for (const band of orderedBands) {
    const min = Number(band.min);
    const max = Number(band.max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    if (!values.some(v => v >= min && v <= max)) continue;
    return resolveLocalizedFeedback(
      band.feedback_if_wrong,
      locale,
      resolveLocalizedFeedback(numericValidation.feedback_if_wrong, locale, null),
    );
  }
  return null;
}

export function conceptHasEvidence(node, studentMsg, locale = DEFAULT_LOCALE, context = {}) {
  const sourceMessage = String(studentMsg || '');
  if (contradictedAngleVertexClaim(node, sourceMessage, locale)) return false;
  studentMsg = normalizeLearnerMathNotation(studentMsg);
  const { cart = null, conceptId = null, allowBareActiveNumeric = false } = context;
  const hasDeclaredValidation = Array.isArray(node?.evidence_validations) && node.evidence_validations.length > 0;
  const requiresChoiceLetter = node?.requires_choice_letter === true;
  if (cart && conceptId && isAnswerConceptId(conceptId) && messageContradictsCartFinalOption(cart, studentMsg, locale)) {
    return false;
  }
  if (!hasDeclaredValidation && cart && conceptId && isAnswerConceptId(conceptId) && !requiresChoiceLetter && studentMatchesFinalAnswer(cart, studentMsg, locale)) {
    return true;
  }
  // A value inside its rounding band cannot earn result evidence when the
  // learner's submitted numeric derivation contains an explicitly false
  // arithmetic equality. Keep the authored tolerance; require coherent work.
  if (node?.numeric_validation
    && numericResultAssertionStatus(studentMsg, node, locale) === 'contradicted') return false;

  const proportion = proportionEvidenceMatch(node, studentMsg);
  const legacySineLaw = node?.proportion_validation?.type === 'sine_law';
  const structuralNumeric = matchesStructuralNumericEvidence(node, studentMsg, {
    requiresNumeric: evidenceRequiresNumeric(node),
  });
  let numeric = node.numeric_validation
    ? numericValueMatch(
      studentMsg,
      node.numeric_validation.expected,
      node.numeric_validation.tolerance,
      numericValidationContext(node, locale),
    )
    : false;
  if (numeric && !numericValueIsResult(studentMsg, node, locale)) numeric = false;
  if (!numeric && node.numeric_validation
    && explicitNumericExpressionIsResult(studentMsg, node, locale)) numeric = true;
  if (!numeric && node.numeric_validation && inverseTrigResultEvidence(studentMsg, node, locale)) {
    numeric = true;
  }
  if (!numeric && node.numeric_validation) {
    numeric = sineLawProductEvidence(
      studentMsg,
      node.numeric_validation.expected,
      node.numeric_validation.tolerance,
    );
  }
  if (numeric && findRejectBandMatch(node.numeric_validation, studentMsg, locale)) {
    numeric = false;
  }
  const bareActiveNumeric = allowBareActiveNumeric && activeBareNumericEvidence(node, studentMsg);
  let patternMatch = false;
  if (node.validation_pattern) {
    try { patternMatch = new RegExp(node.validation_pattern).test(studentMsg); }
    catch { /* invalid regex in cartridge — skip */ }
  }
  // Explicit mathematical declarations are the mastery contract, not optional
  // hints. Legacy keywords still guide partial teaching; they cannot override a
  // failed equation, conjunction, required form, or result-bearing calculation.
  if (hasDeclaredValidation) {
    const declared = { ...node, proportion_validation: undefined, rational_form_validation: undefined };
    const completeMatch = text => matchesStructuralEvidence(declared, text, { requiresNumeric: evidenceRequiresNumeric(node) });
    // Judge the student's complete assertion. Extracting an authored keyword
    // prefix could turn "slope = -0.5 + 1" into the different claim "slope = -0.5".
    // Each structural parser owns support for prose and equivalent forms.
    const matchesDeclared = completeMatch(studentMsg);
    const proposedQuestionEquation = learnerProposedEquationFromQuestion(studentMsg);
    const matchesProposedQuestionEquation = Boolean(proposedQuestionEquation
      && evidenceValidationSpecs(node).some(spec => spec.type === 'equation_equivalence')
      && completeMatch(proposedQuestionEquation));
    const matchesAuthoredScalarMapping = authoredScalarMappingPatternMatch(node, studentMsg, patternMatch);
    // A symbolic named-side law can be followed by its source-owned numeric
    // substitutions in one turn. Validate the complete symbolic assertion and
    // every other equality against the cartridge's declared evidence owners;
    // a false row or a foreign angle cannot be discarded as mere prose.
    const namedSideSpecs = evidenceValidationSpecs(node).filter(spec =>
      spec.type === 'equation_equivalence'
      && Object.keys(spec.symbol_bindings || {}).filter(name => /^[A-Z]{2}$/.test(name)).length >= 2);
    const namedSideProof = !matchesDeclared && cart && namedSideSpecs.length > 0 && (() => {
      const equations = assertionClauses(studentMsg, { includeQuestions: true })
        .filter(clause => /[=≈]/u.test(clause) && !/[?？]/u.test(clause));
      if (!equations.length) return false;
      const symbolicWitness = namedSideSpecs.some(spec => equations.some(clause => {
        const sides = Object.keys(spec.symbol_bindings).filter(name => /^[A-Z]{2}$/.test(name));
        return sides.filter(name => new RegExp(`\\b${name}\\b`, 'u').test(clause)).length >= 2
          && matchesStructuralEvidence({ evidence_validations: [spec] }, clause);
      }));
      return symbolicWitness && equations.every(clause => Object.values(cart.concepts || {})
        .some(owner => matchesStructuralEvidence(owner, clause)));
    })();
    if (evidenceRequiresNumeric(node) && node.numeric_validation) {
      return matchesStructuralNumericEvidence(declared, studentMsg)
        || numeric || bareActiveNumeric;
    }
    return matchesDeclared || matchesProposedQuestionEquation || matchesAuthoredScalarMapping || namedSideProof
      || (allowBareActiveNumeric && activeBareDeclaredEvidence(node, studentMsg));
  }
  // prioritize structural for math procedure concepts per AC5 (no reliance on keyword bloat for core)
  if (proportion) {
    if (evidenceRequiresNumeric(node) && node.numeric_validation) {
      return structuralNumeric || numeric || patternMatch;
    }
    return true;
  }
  const localized = pickArray(node.evidence_keywords, locale).value;
  const enList = pickArray(node.evidence_keywords, 'en').value;
  const keywords = Array.from(new Set([...(localized || []), ...(enList || [])]));
  const matched = keywords.some(kw => keywordMatch(studentMsg, kw)
    || (/[∠∢]/u.test(sourceMessage) && keywordMatch(sourceMessage, kw)));

  // Legacy declarations also carry authored mathematical forms not yet parsed
  // structurally (for example an evaluated sine). Preserve those existing
  // witnesses, but never turn a mere method/topic name into relationship credit.
  const authoredRelationMatch = legacySineLaw && keywords.some(kw => /[=/]/.test(kw) && keywordMatch(studentMsg, kw));
  if (legacySineLaw && !proportion && !authoredRelationMatch
    && !sineLawVerbalRelationshipEvidence(studentMsg, node.proportion_validation.pairs)) return false;

  if (evidenceRequiresNumeric(node) && node.numeric_validation) {
    // For numeric-result concepts, full credit requires the numeric value (or pattern).
    // Proportion/setup is handled separately via hasProportionSetupEvidence / shouldPreferComputeNudge to avoid lighting result from setup alone.
    return numeric || bareActiveNumeric || patternMatch;
  }
  return matched || proportion || numeric || bareActiveNumeric || patternMatch;
}

export function findNumericMismatchFeedback(node, studentMsg, locale = DEFAULT_LOCALE, options = {}) {
  if (!node?.numeric_validation || sessionHasNoNumbers(studentMsg)) return null;
  // Numbers inside a request about a method are not a failed result attempt.
  // Retain checkable equalities and explicitly contradicted quantity claims;
  // otherwise leave uncertainty to teaching instead of inventing an error.
  const move = classifyStudentMove(studentMsg, locale);
  const resultStatus = numericResultAssertionStatus(studentMsg, node, locale, { diagnosticConditionalConclusion: true });
  const { expected, tolerance, feedback_if_wrong } = node.numeric_validation;
  const target = Number(expected);
  const margin = Number(tolerance ?? 0);
  if (!Number.isFinite(target) || !Number.isFinite(margin)) return null;
  const activeClaimAssessments = assertionClauses(String(studentMsg), { includeQuestions: true })
    .map(clause => assessQuantityClaim(clause, {
      aliases: pickArray(node.numeric_validation.required_keywords, locale).value || [],
      expected: target,
      tolerance: margin,
    }));
  const hasOwnedActiveClaim = activeClaimAssessments.some(claim => claim.found);
  // Disclosure permission requires an explicit claim about this quantity;
  // the usual mismatch prompt may also handle bare active-step answers.
  if (options.requireOwnedClaim && !hasOwnedActiveClaim) return null;
  const explicitContradiction = resultStatus === 'contradicted'
    || activeClaimAssessments.some(claim => claim.found && !claim.valid);
  if (move.meta?.explanation_request
    && !/[=≈]|\b(?:equals?|égale?|egal)\b/iu.test(String(studentMsg))
    && !explicitContradiction) return null;
  // A source-owned, explicitly named wrong result outranks broad setup/partial
  // exemptions. Those exemptions protect unowned givens, not a checkable error.
  if (!explicitContradiction && shouldSkipNumericMismatch(node, studentMsg, { ...options, locale })) return null;

  const bandFeedback = findRejectBandMatch(node.numeric_validation, studentMsg, locale);
  if (bandFeedback) return bandFeedback;

  const values = extractNumericValues(studentMsg);
  if (!values.length) return null;
  if (!explicitContradiction
    && (resultStatus === 'verified' || activeClaimAssessments.some(claim => claim.valid))) return null;
  // A multi-value equation plus a learner question can contain two intents:
  // discuss the method and ask about it. Unless it explicitly claims the active
  // quantity, its operands are not evidence of a wrong active result. Keep the
  // normal active-prompt numeric path for bare answers and authored task errors.
  const hasQuestionIntent = /[?？]|\b(?:why|how|what makes|can we|could we|is it|does this)\b/iu.test(String(studentMsg));
  const hasMultiValueWork = values.length > 1 && /[=≈]/u.test(String(studentMsg));
  if (!explicitContradiction && !hasOwnedActiveClaim && hasQuestionIntent && hasMultiValueWork) return null;
  if (!explicitContradiction && values.length > 1 && resultStatus === 'missing'
    && /[?？]/u.test(String(studentMsg)) && !/[=≈]|\b(?:equals?|égale?|egal)\b/iu.test(String(studentMsg))) return null;
  if (resultStatus !== 'contradicted'
    && values.some(v => Math.abs(v - target) <= margin)
    && numericValueIsResult(studentMsg, node, locale)) return null;

  if (!evidenceRequiresNumeric(node)) return null;
  const farValues = values.filter(v => Math.abs(v - target) > Math.max(margin * 2, 0.04));
  if (!farValues.length) return null;
  return pick(feedback_if_wrong, locale).value || null;
}

function sessionHasNoNumbers(text) {
  return extractNumericValues(text).length === 0;
}

function cartridgeEvidenceImplications(cart) {
  const raw = cart?.evidence_implications;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => ({
      childId: entry?.child || entry?.childId,
      parentId: entry?.parent || entry?.parentId,
    }))
    .filter((entry) => entry.childId && entry.parentId);
}

function implicationParentsForChildEvidence(cart, session, hasChildEvidence, locale = DEFAULT_LOCALE) {
  const toLight = [];
  for (const { childId, parentId } of cartridgeEvidenceImplications(cart)) {
    const parent = cart.concepts?.[parentId];
    const child = cart.concepts?.[childId];
    if (!parent || !child) continue;
    if (session.conceptStates[parentId] !== 'BLOCKED') continue;
    if (!hasChildEvidence(child, locale)) continue;
    toLight.push(parentId);
  }
  return toLight;
}

export function downstreamImplicationParentIds(cart, session, studentMsg, locale = DEFAULT_LOCALE) {
  return implicationParentsForChildEvidence(
    cart,
    session,
    (child, loc) => conceptHasEvidence(child, studentMsg, loc),
    locale,
  );
}

function lastDependencyEvidenceMessageIndex(cart, parentId, historyMessages, locale = DEFAULT_LOCALE) {
  const deps = cart.concepts?.[parentId]?.depends_on || [];
  if (!deps.length) return -1;
  const messages = Array.isArray(historyMessages) ? historyMessages : [];
  let last = -1;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const evidencesAnyDep = deps.some((depId) => {
      const node = cart.concepts?.[depId];
      return node && conceptHasEvidence(node, msg, locale);
    });
    if (evidencesAnyDep) last = i;
  }
  return last;
}

/**
 * Credit blocked implication parents after direct history evidence is applied.
 * Only child evidence from messages at/after the last dependency-evidence turn is
 * considered so out-of-order API inserts cannot skip-ahead past setup.
 */
export function cascadeDownstreamImplicationsFromHistory(
  cart,
  session,
  historyMessages,
  locale = DEFAULT_LOCALE,
) {
  const order = cart?.concept_order || [];
  const messages = Array.isArray(historyMessages) ? historyMessages : [];
  const parents = [];

  for (const { childId, parentId } of cartridgeEvidenceImplications(cart)) {
    const parent = cart.concepts?.[parentId];
    const child = cart.concepts?.[childId];
    if (!parent || !child) continue;
    if (session.conceptStates[parentId] !== 'BLOCKED') continue;

    const prereqMessageIndex = lastDependencyEvidenceMessageIndex(cart, parentId, messages, locale);
    const hasOrderedChildEvidence = messages.some(
      (msg, index) => index >= prereqMessageIndex && conceptHasEvidence(child, msg, locale),
    );
    if (!hasOrderedChildEvidence) continue;
    parents.push(parentId);
  }

  return parents.sort((a, b) => {
    const ai = order.indexOf(a);
    const bi = order.indexOf(b);
    if (ai < 0 && bi < 0) return 0;
    if (ai < 0) return 1;
    if (bi < 0) return -1;
    return ai - bi;
  });
}
