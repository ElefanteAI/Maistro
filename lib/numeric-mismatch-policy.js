import { extractNumericValues, keywordMatch, normalizeUnicode } from './matching.js';
import { conceptHasEvidence, hasProportionSetupEvidence } from './concept-evidence.js';
import { evidenceValidationSpecs, matchesStructuralEvidence } from './evidence-validator-registry.js';
import { equationEquivalentEvidence, expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { assertionClauses } from './numeric-result-evidence.js';

const LABELING_CONTEXT_RE = /\b(?:opposite|adjacent|hypotenuse|parallel|side|angle|vertex|which|what is|label|base|leg|cm\b|degree)/i;
const TRIG_SETUP_RE = /\b(?:sin|cos|tan|sine|cosine|tangent|\/|ratio|proportion)\b/i;
const NUMERIC_ANSWER_INTENT_RE = /\b(?:answer|result|equals?|got|about|around|approx(?:imately)?|roughly|nearly|close to|réponse|résultat|égale?s?|obtiens?|environ|approximativement|presque)\b|(?:\d(?:[.,]\d+)?\s*[- ]?ish\b)|[=≈≃~]/i;

function valueNear(a, b, tol = 0.05) {
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return Math.abs(x - y) <= Math.max(tol, Math.abs(y) * 0.02);
}

function ignoreValuesForNode(node) {
  const raw = node?.numeric_validation?.ignore_values;
  if (!Array.isArray(raw)) return [];
  return raw.map(Number).filter(Number.isFinite);
}

function addNumericLiteral(set, raw) {
  const n = Number(String(raw ?? '').replace(/°/g, '').replace(',', '.'));
  if (Number.isFinite(n)) set.add(n);
}

/** Literals declared in proportion_validation (angles, sides) — cartridge-driven, not question-specific. */
export function proportionSetupLiterals(node) {
  const spec = node?.proportion_validation;
  if (!spec?.type) return [];
  const out = new Set();
  if (spec.type === 'trig_ratio') {
    for (const a of [].concat(spec.angle || [])) addNumericLiteral(out, a);
    for (const s of [].concat(spec.numerator || [], spec.denominator || [])) addNumericLiteral(out, s);
  }
  if (spec.type === 'sine_law') {
    for (const pair of spec.pairs || []) {
      for (const s of pair.sides || []) addNumericLiteral(out, s);
      for (const a of pair.angles || []) addNumericLiteral(out, a);
    }
  }
  return [...out];
}

/** Numeric givens from diagram.description — shared across steps in one cartridge. */
export function diagramLiteralsFromCart(cart) {
  if (!cart?.diagram) return [];
  const nums = new Set();
  for (const loc of ['en', 'fr']) {
    const text = cart.diagram.description?.[loc];
    if (!text) continue;
    for (const v of extractNumericValues(text)) nums.add(v);
  }
  return [...nums];
}

/** Effective diagram/setup literals for label-intent detection on any step. */
export function effectiveLabelLiterals(node, cart = null) {
  const merged = new Set([
    ...ignoreValuesForNode(node),
    ...proportionSetupLiterals(node),
  ]);
  if (cart) {
    for (const v of diagramLiteralsFromCart(cart)) merged.add(v);
  }
  return [...merged];
}

function messageClaimsStepNumericAnswer(node, studentMsg) {
  const expected = Number(node?.numeric_validation?.expected);
  const tol = Number(node?.numeric_validation?.tolerance ?? 0.5);
  if (!Number.isFinite(expected)) return false;
  return extractNumericValues(studentMsg).some((v) => Math.abs(v - expected) <= tol);
}

export function requiredNumericContextMatches(node, studentMsg) {
  const raw = node?.numeric_validation?.required_keywords;
  const required = Array.isArray(raw)
    ? raw
    : Object.values(raw || {}).flatMap((value) => Array.isArray(value) ? value : []);
  return required.length > 0 && required.some((keyword) => keywordMatch(studentMsg, keyword));
}

function hasRequiredNumericContext(node) {
  const raw = node?.numeric_validation?.required_keywords;
  return (Array.isArray(raw) ? raw : Object.values(raw || {}).flat()).some(Boolean);
}

function explicitlyLabelsNumericQuantity(studentMsg) {
  const raw = String(studentMsg || '');
  return /(?:\b(?:sin|cos|tan)\s*\([^)]*\)|\b(?:angle|mean|median|mode|range|area|perimeter|height|volume|slope|[A-Za-z]{1,4})\b)\s*(?:=|≈|\bis\b|\best\b)[^\n]{0,20}\d/i.test(raw);
}

/** Student named a diagram constant, not answering the step's expected value. */
export function isLikelyDiagramLabelReply(studentMsg, labelLiterals = []) {
  const values = extractNumericValues(studentMsg);
  if (!values.length || !labelLiterals.length) return false;
  const text = String(studentMsg || '').trim();
  const broadLabelMatch = values.every((v) => labelLiterals.some((iv) => valueNear(v, iv, 0.5)));
  if (!broadLabelMatch) return false;

  // Explicit labeling language can reasonably round a diagram value. Without that
  // language, require an actual literal match so a nearby wrong answer is corrected.
  if (LABELING_CONTEXT_RE.test(text)) return true;
  if (NUMERIC_ANSWER_INTENT_RE.test(text)) return false;
  const exactLabelMatch = values.every((v) => labelLiterals.some((iv) => valueNear(v, iv, 0.02)));
  return exactLabelMatch && values.length === 1 && !TRIG_SETUP_RE.test(text);
}

/** Number matches a prior step's expected value — student answered an earlier step. */
export function matchesUpstreamNumericExpected(cart, targetId, studentMsg) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const idx = order.indexOf(targetId);
  if (idx <= 0) return false;
  const values = extractNumericValues(studentMsg);
  if (!values.length) return false;
  for (let i = 0; i < idx; i++) {
    const node = cart.concepts?.[order[i]];
    const expected = Number(node?.numeric_validation?.expected);
    const tol = Number(node?.numeric_validation?.tolerance ?? 0.5);
    if (!Number.isFinite(expected)) continue;
    if (values.some((v) => Math.abs(v - expected) <= tol)) return true;
  }
  return false;
}

function upstreamNumericExpectedValues(cart, targetId) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const idx = order.indexOf(targetId);
  if (idx <= 0) return [];
  const expectedValues = [];
  for (let i = 0; i < idx; i++) {
    const node = cart.concepts?.[order[i]];
    const expected = Number(node?.numeric_validation?.expected);
    if (Number.isFinite(expected)) expectedValues.push(expected);
  }
  return expectedValues;
}

function allValuesAreUpstreamOrLabels(cart, targetId, node, studentMsg, labelLiterals = []) {
  const values = extractNumericValues(studentMsg);
  if (!values.length) return false;
  const upstream = upstreamNumericExpectedValues(cart, targetId);
  return values.every((v) => (
    labelLiterals.some((label) => valueNear(v, label, 0.5))
    || upstream.some((expected) => valueNear(v, expected, 0.5))
  ));
}

/** Number matches a later step's expected value — student may be ahead of active step. */
export function matchesDownstreamNumericExpected(cart, targetId, studentMsg) {
  const order = cart?.concept_order || Object.keys(cart?.concepts || {});
  const idx = order.indexOf(targetId);
  if (idx < 0) return false;
  const values = extractNumericValues(studentMsg);
  if (!values.length) return false;
  for (let i = idx + 1; i < order.length; i++) {
    const node = cart.concepts?.[order[i]];
    const expected = Number(node?.numeric_validation?.expected);
    const tol = Number(node?.numeric_validation?.tolerance ?? 0.5);
    if (!Number.isFinite(expected)) continue;
    if (values.some((v) => Math.abs(v - expected) <= tol)) return true;
  }
  return false;
}

/** Bank-wide skip rules before emitting feedback_if_wrong. */
export function shouldSkipNumericMismatch(node, studentMsg, options = {}) {
  if (!node?.numeric_validation) return true;
  if (isDeclaredArithmeticPartial(node, studentMsg)) return true;
  if (hasProportionSetupEvidence(node, studentMsg)) return true;
  if (options.skipForDownstreamProportion) return true;

  const cart = options.cart;
  const targetId = options.targetId;
  if (cart && targetId && fullyProvesUpstreamQuantities(cart, targetId, studentMsg, options.locale || 'en')) return true;
  if (cart && targetId) {
    const order = cart.concept_order || Object.keys(cart.concepts || {});
    const idx = order.indexOf(targetId);
    for (let i = 0; i < idx; i++) {
      const upstream = cart.concepts?.[order[i]];
      if (upstream?.proportion_validation && hasProportionSetupEvidence(upstream, studentMsg)) {
        return true;
      }
    }
  }

  const labelLiterals = effectiveLabelLiterals(node, cart);
  const claimsActiveNumericContext = requiredNumericContextMatches(node, studentMsg);
  if (
    hasRequiredNumericContext(node)
    && !claimsActiveNumericContext
    && explicitlyLabelsNumericQuantity(studentMsg)
  ) return true;
  if (!claimsActiveNumericContext && isLikelyDiagramLabelReply(studentMsg, labelLiterals)) return true;

  if (
    cart
    && targetId
    && matchesUpstreamNumericExpected(cart, targetId, studentMsg)
    && allValuesAreUpstreamOrLabels(cart, targetId, node, studentMsg, labelLiterals)
  ) {
    return true;
  }

  // A correct downstream value does not cancel a separately named claim about
  // this quantity. Retain the exemption for work that does not claim this step.
  if (!claimsActiveNumericContext && cart && targetId && matchesDownstreamNumericExpected(cart, targetId, studentMsg)) {
    return true;
  }

  if (TRIG_SETUP_RE.test(studentMsg) && !messageClaimsStepNumericAnswer(node, studentMsg)) {
    const values = extractNumericValues(studentMsg);
    if (
      values.length
      && labelLiterals.length
      && values.every((v) => labelLiterals.some((l) => valueNear(v, l, 0.5)))
    ) {
      return true;
    }
  }

  return false;
}

/** Correct work toward an authored arithmetic operand is partial, not a wrong
 * final answer. This only suppresses mismatch feedback; it never grants mastery. */
function isDeclaredArithmeticPartial(node, message) {
  const raw = normalizeUnicode(String(message || '')).replace(/,(?=\d)/g, '.').replace(/[.!]\s*$/, '').trim();
  if (/[?？]/.test(raw)) return false;
  const parts = raw.split('=').map(part => part.trim());
  const numericExpression = expression => /^[\d.\s()+\-*/^]+$/.test(expression);
  const valueIs = (expression, expected) => numericExpression(expression)
    && expressionEquivalentEvidence(expression, { type: 'expression_equivalence', expected: String(expected) });
  return evidenceValidationSpecs(node).some(spec => {
    if (spec.type !== 'arithmetic_relation' || !Array.isArray(spec.operands) || spec.operands.length !== 2) return false;
    if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return spec.operands.some(operand => Math.abs(Number(raw) - Number(operand)) < 1e-10);
    if (parts.length === 2 && spec.operands.some(operand => valueIs(parts[0], operand) && valueIs(parts[1], operand))) return true;
    const last = parts.at(-1);
    if (/[*/+\-()]/.test(last) && valueIs(last, spec.result)) return true;
    if (!['divide', '/', '÷'].includes(spec.operator)) return false;
    return (spec.context_aliases || []).filter(alias => /^[a-z]$/i.test(alias)).some(variable => equationEquivalentEvidence(raw, {
      type: 'equation_equivalence', variables: [variable], expected: `${spec.operands[1]}*${variable}=${spec.operands[0]}`,
    }));
  });
}

function fullyProvesUpstreamQuantities(cart, targetId, message, locale) {
  const order = cart.concept_order || Object.keys(cart.concepts || {});
  const index = order.indexOf(targetId);
  if (index <= 0) return false;
  const proven = order.slice(0, index).map(id => cart.concepts[id]).filter(prior => (
    prior?.numeric_validation || evidenceValidationSpecs(prior).some(spec => spec.type === 'quantity_claims')
  ) && conceptHasEvidence(prior, message, locale));
  if (!proven.length) return false;
  const numericClauses = assertionClauses(message).filter(clause => extractNumericValues(clause).length > 0);
  return numericClauses.length > 0 && numericClauses.every(clause => proven.some(prior => {
    if (conceptHasEvidence(prior, clause, locale)) return true;
    // A complete conjunction may contain several independently checked clauses.
    // Verify each against its own authored claim; do not waive a mixed active
    // error simply because some earlier values in the message were correct.
    return evidenceValidationSpecs(prior).some(spec => spec.type === 'quantity_claims'
      && spec.claims.some(claim => matchesStructuralEvidence({
        ...prior, proportion_validation: undefined, rational_form_validation: undefined,
        evidence_validations: [{ ...spec, claims: [claim] }],
      }, clause)));
  }));
}
