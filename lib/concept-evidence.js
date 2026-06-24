import { pick, pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch, numericValueMatch, extractNumericValues, leakagePhraseMatch } from './matching.js';
import { compactForHygiene } from './evidence-hygiene.js';
import { sineLawPairingEvidence, trigRatioEvidence } from './proportion-evidence.js';
import { factoredFractionEvidence } from './rational-form-evidence.js';

const ANSWER_CONCEPT_RE = /identifies_answer|selects_answer|final_answer|choose_answer/i;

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

/** Student stated the cartridge final answer (expression or option label). */
export function studentMatchesFinalAnswer(cart, studentMsg, locale = DEFAULT_LOCALE) {
  const raw = pick(cart?.final_answer, locale).value
    || pick(cart?.final_answer, 'en').value
    || '';
  const expr = extractFinalAnswerExpression(cart, locale);
  if (expr && expr.length >= 4) {
    if (leakagePhraseMatch(studentMsg, expr) || keywordMatch(studentMsg, expr)) return true;
  }
  const letter = String(raw).match(/(?:^|[\s(])([abcd])\)/i)?.[1]
    || String(raw).match(/\boption\s+([abcd])\b/i)?.[1];
  if (letter && keywordMatch(studentMsg, letter)) return true;
  return false;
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
  return Boolean(node?.numeric_validation && node?.llm_judge_requires_evidence === true);
}

function proportionEvidenceMatch(node, studentMsg) {
  const spec = node?.proportion_validation;
  if (!spec?.type) return false;
  if (spec.type === 'sine_law') {
    if (!spec?.pairs) return false;
    return sineLawPairingEvidence(studentMsg, spec.pairs);
  }
  if (spec.type === 'trig_ratio') {
    return trigRatioEvidence(studentMsg, spec);
  }
  return false;
}

export function hasProportionSetupEvidence(node, studentMsg) {
  return proportionEvidenceMatch(node, studentMsg);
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

function rationalFormEvidenceMatch(node, studentMsg) {
  const spec = node?.rational_form_validation;
  if (!spec?.type) return false;
  if (spec.type === 'factored_fraction') {
    return factoredFractionEvidence(studentMsg, spec);
  }
  return false;
}

function findRejectBandMatch(numericValidation, studentMsg, locale = DEFAULT_LOCALE) {
  if (!numericValidation?.reject_bands) return null;
  const values = extractNumericValues(studentMsg);
  if (!values.length) return null;
  const bands = Array.isArray(numericValidation.reject_bands) ? numericValidation.reject_bands : [];
  for (const band of bands) {
    const min = Number(band.min);
    const max = Number(band.max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    if (!values.some(v => v >= min && v <= max)) continue;
    const localized = pickArray(band.feedback_if_wrong, locale).value;
    return localized || band.feedback_if_wrong || numericValidation.feedback_if_wrong || null;
  }
  return null;
}

export function conceptHasEvidence(node, studentMsg, locale = DEFAULT_LOCALE, context = {}) {
  const { cart = null, conceptId = null } = context;
  if (cart && conceptId && isAnswerConceptId(conceptId) && studentMatchesFinalAnswer(cart, studentMsg, locale)) {
    return true;
  }

  const localized = pickArray(node.evidence_keywords, locale).value;
  const enList = pickArray(node.evidence_keywords, 'en').value;
  const keywords = Array.from(new Set([...(localized || []), ...(enList || [])]));
  const matched = keywords.some(kw => keywordMatch(studentMsg, kw));
  const proportion = proportionEvidenceMatch(node, studentMsg);
  const rationalForm = rationalFormEvidenceMatch(node, studentMsg);
  let numeric = node.numeric_validation
    ? numericValueMatch(
      studentMsg,
      node.numeric_validation.expected,
      node.numeric_validation.tolerance,
      numericValidationContext(node, locale),
    )
    : false;
  if (numeric && findRejectBandMatch(node.numeric_validation, studentMsg, locale)) {
    numeric = false;
  }
  let patternMatch = false;
  if (node.validation_pattern) {
    try { patternMatch = new RegExp(node.validation_pattern).test(studentMsg); }
    catch { /* invalid regex in cartridge — skip */ }
  }

  if (evidenceRequiresNumeric(node) && node.numeric_validation) {
    return numeric || proportion || patternMatch;
  }
  return matched || proportion || rationalForm || numeric || patternMatch;
}

export function findNumericMismatchFeedback(node, studentMsg, locale = DEFAULT_LOCALE, options = {}) {
  if (!node?.numeric_validation || sessionHasNoNumbers(studentMsg)) return null;
  if (proportionEvidenceMatch(node, studentMsg)) return null;
  if (options.skipForDownstreamProportion) return null;
  const { expected, tolerance, feedback_if_wrong } = node.numeric_validation;
  const target = Number(expected);
  const margin = Number(tolerance ?? 0);
  if (!Number.isFinite(target) || !Number.isFinite(margin)) return null;

  const bandFeedback = findRejectBandMatch(node.numeric_validation, studentMsg, locale);
  if (bandFeedback) return bandFeedback;

  const values = extractNumericValues(studentMsg);
  if (!values.length) return null;
  if (values.some(v => Math.abs(v - target) <= margin)) return null;

  if (!evidenceRequiresNumeric(node)) return null;
  const farValues = values.filter(v => Math.abs(v - target) > Math.max(margin * 2, 0.04));
  if (!farValues.length) return null;
  return feedback_if_wrong || null;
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

export function downstreamImplicationParentIds(cart, session, studentMsg, locale = DEFAULT_LOCALE) {
  const toLight = [];
  for (const { childId, parentId } of cartridgeEvidenceImplications(cart)) {
    const parent = cart.concepts?.[parentId];
    const child = cart.concepts?.[childId];
    if (!parent || !child) continue;
    if (session.conceptStates[parentId] !== 'BLOCKED') continue;
    if (!conceptHasEvidence(child, studentMsg, locale)) continue;
    toLight.push(parentId);
  }
  return toLight;
}