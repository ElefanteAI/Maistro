import { pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch, numericValueMatch } from './matching.js';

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

function evidenceRequiresNumeric(node) {
  if (node?.evidence_requires_numeric === true) return true;
  return Boolean(node?.numeric_validation && node?.llm_judge_requires_evidence === true);
}

export function conceptHasEvidence(node, studentMsg, locale = DEFAULT_LOCALE) {
  const localized = pickArray(node.evidence_keywords, locale).value;
  const enList = pickArray(node.evidence_keywords, 'en').value;
  const keywords = Array.from(new Set([...(localized || []), ...(enList || [])]));
  const matched = keywords.some(kw => keywordMatch(studentMsg, kw));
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
  return matched || numeric || patternMatch;
}