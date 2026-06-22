import { pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch, numericValueMatch, extractNumericValues } from './matching.js';
import { sineLawPairingEvidence } from './proportion-evidence.js';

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
  if (!spec?.pairs || spec.type !== 'sine_law') return false;
  return sineLawPairingEvidence(studentMsg, spec.pairs);
}

export function conceptHasEvidence(node, studentMsg, locale = DEFAULT_LOCALE) {
  const localized = pickArray(node.evidence_keywords, locale).value;
  const enList = pickArray(node.evidence_keywords, 'en').value;
  const keywords = Array.from(new Set([...(localized || []), ...(enList || [])]));
  const matched = keywords.some(kw => keywordMatch(studentMsg, kw));
  const proportion = proportionEvidenceMatch(node, studentMsg);
  const numeric = node.numeric_validation
    ? numericValueMatch(
      studentMsg,
      node.numeric_validation.expected,
      node.numeric_validation.tolerance,
      numericValidationContext(node, locale),
    )
    : false;
  let patternMatch = false;
  if (node.validation_pattern) {
    try { patternMatch = new RegExp(node.validation_pattern).test(studentMsg); }
    catch { /* invalid regex in cartridge — skip */ }
  }

  if (evidenceRequiresNumeric(node) && node.numeric_validation) {
    return numeric || patternMatch;
  }
  return matched || proportion || numeric || patternMatch;
}

export function findNumericMismatchFeedback(node, studentMsg, locale = DEFAULT_LOCALE) {
  if (!node?.numeric_validation || sessionHasNoNumbers(studentMsg)) return null;
  const { expected, tolerance, feedback_if_wrong, reject_bands } = node.numeric_validation;
  const target = Number(expected);
  const margin = Number(tolerance ?? 0);
  if (!Number.isFinite(target) || !Number.isFinite(margin)) return null;

  const values = extractNumericValues(studentMsg);
  if (!values.length) return null;
  if (values.some(v => Math.abs(v - target) <= margin)) return null;

  const bands = Array.isArray(reject_bands) ? reject_bands : [];
  for (const band of bands) {
    const min = Number(band.min);
    const max = Number(band.max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
    if (values.some(v => v >= min && v <= max)) {
      const localized = pickArray(band.feedback_if_wrong, locale).value;
      return localized || band.feedback_if_wrong || feedback_if_wrong || null;
    }
  }

  if (!evidenceRequiresNumeric(node)) return null;
  const farValues = values.filter(v => Math.abs(v - target) > Math.max(margin * 2, 0.04));
  if (!farValues.length) return null;
  return feedback_if_wrong || null;
}

function sessionHasNoNumbers(text) {
  return extractNumericValues(text).length === 0;
}

const DOWNSTREAM_IMPLICATIONS = [
  { childId: 'computes_sin_d', parentId: 'sets_angle_d_sine_law' },
  { childId: 'finds_angle_d', parentId: 'computes_sin_d' },
];

export function downstreamImplicationParentIds(cart, session, studentMsg, locale = DEFAULT_LOCALE) {
  const toLight = [];
  for (const { childId, parentId } of DOWNSTREAM_IMPLICATIONS) {
    const parent = cart.concepts?.[parentId];
    const child = cart.concepts?.[childId];
    if (!parent || !child) continue;
    if (session.conceptStates[parentId] !== 'BLOCKED') continue;
    if (!conceptHasEvidence(child, studentMsg, locale)) continue;
    toLight.push(parentId);
  }
  return toLight;
}