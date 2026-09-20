import {
  productFormulaEvidence,
  sineLawSetupEvidence,
  solveRelationEvidence,
  trigRatioEvidence,
  trigRatioSetupEvidence,
} from './proportion-evidence.js';
import { factoredFractionEvidence } from './rational-form-evidence.js';
import {
  equationEquivalentEvidence,
  equationEvidenceHasZeroSide,
  equationEvidenceHasIsolatedVariable,
  equationEvidenceIsExpanded,
  expressionEquivalentEvidence,
  relationEquivalentEvidence,
} from './algebraic-equivalence.js';
import { quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';
import { normalizeUnicode } from './matching.js';
import { numericCollectionEvidence } from './collection-evidence.js';

function completeRootSetEvidence(message, spec, context) {
  if (spec.required_form) return false;
  const variables = spec.variables || ['x'];
  if (variables.length !== 1 || !/^[a-z]$/i.test(variables[0])) return false;
  const variable = variables[0];
  const roots = [...String(message || '').replace(/[−–—]/g, '-').matchAll(new RegExp(`\\b${variable}\\s*=\\s*(-?\\d+(?:[.,]\\d+)?)(?!\\d|[.,]\\d|\\s*[+*/^−-])`, 'gi'))]
    .map(match => Number(match[1].replace(',', '.')));
  const unique = [...new Set(roots)];
  if (unique.length < 2) return false;
  let expected = spec.expected;
  if (spec.type === 'expression_equivalence') {
    expected = `${spec.expected}=0`;
    const source = context.node?.formula_explanation;
    const explanations = typeof source === 'string' ? [source] : Object.values(source || {});
    const compact = text => normalizeUnicode(text).replace(/\s+/g, '');
    const sourcePattern = new RegExp(`${compact(expected).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d|[.,]\\d)`);
    if (!explanations.some(text => sourcePattern.test(compact(text)))) return false;
  }
  // Reconstruct the claimed complete root set, then use the existing equation
  // validator. A missing or additional root changes the polynomial and fails.
  const candidate = `${unique.map(root => `(${variable}-(${root}))`).join('*')}=0`;
  return equationEquivalentEvidence(candidate, { type: 'equation_equivalence', expected, variables });
}

function expressionHasRequiredForm(message, spec) {
  if (!spec.required_form) return true;
  if (['expanded', 'expanded_square'].includes(spec.required_form)) return true; // Checked by the math parser.
  if (spec.required_form !== 'authored_factorization') return false;
  const compact = value => String(value ?? '')
    .toLowerCase().replace(/[−–—]/g, '-').replace(/[×·*\s]/g, '');
  const candidate = compact(message);
  return Array.isArray(spec.accepted_forms)
    && spec.accepted_forms.some(form => candidate.includes(compact(form)));
}

const VALIDATORS = Object.freeze({
  numeric_collection: {
    capability: 'numeric_collection',
    match: (message, spec) => numericCollectionEvidence(message, spec),
  },
  sine_law: {
    capability: 'trigonometric_relationship',
    match: (message, spec) => Boolean(spec.pairs) && sineLawSetupEvidence(message, spec.pairs),
  },
  trig_ratio: {
    capability: 'trigonometric_relationship',
    match: (message, spec, context) => context.requiresNumeric
      ? trigRatioEvidence(message, spec)
      : trigRatioSetupEvidence(message, spec),
    setup: (message, spec) => trigRatioSetupEvidence(message, spec),
  },
  product_formula: {
    capability: 'measurement_formula',
    match: (message, spec) => productFormulaEvidence(message, spec),
  },
  solve_relation: {
    capability: 'equation_equivalence',
    match: (message, spec) => solveRelationEvidence(message, spec),
  },
  factored_fraction: {
    capability: 'rational_forms',
    match: (message, spec) => factoredFractionEvidence(message, spec),
  },
  expression_equivalence: {
    capability: 'algebraic_equivalence',
    match: (message, spec, context) => (expressionHasRequiredForm(message, spec)
      && expressionEquivalentEvidence(message, spec)) || completeRootSetEvidence(message, spec, context),
  },
  equation_equivalence: {
    capability: 'equation_equivalence',
    match: (message, spec, context) => (spec.required_form
      ? (spec.required_form === 'zero_side' && equationEvidenceHasZeroSide(message, spec))
        || (spec.required_form === 'expanded' && equationEvidenceIsExpanded(message, spec))
        || (spec.required_form === 'isolated_variable' && equationEvidenceHasIsolatedVariable(message, spec))
      : equationEquivalentEvidence(message, spec)) || completeRootSetEvidence(message, spec, context),
  },
  quantity_claims: {
    capability: 'multi_quantity_claims',
    match: (message, spec, context) => quantityClaimsEvidence(message, spec, context),
  },
  relation_equivalence: {
    capability: 'relation_equivalence',
    match: (message, spec) => relationEquivalentEvidence(message, spec),
  },
  arithmetic_relation: {
    capability: 'arithmetic_relation',
    provesNumericResult: true,
    match: (message, spec) => arithmeticRelationEvidence(message, spec),
  },
});

export const SUPPORTED_EVIDENCE_VALIDATOR_TYPES = Object.freeze(Object.keys(VALIDATORS));

/** New unified declarations plus compatibility adapters for shipped cartridges. */
export function evidenceValidationSpecs(node) {
  const declared = Array.isArray(node?.evidence_validations) ? node.evidence_validations : [];
  return [
    ...declared,
    ...(node?.proportion_validation?.type ? [node.proportion_validation] : []),
    ...(node?.rational_form_validation?.type ? [node.rational_form_validation] : []),
  ];
}

export function evidenceValidatorCapability(type) {
  return VALIDATORS[type]?.capability || null;
}

/** Assurance fixtures only: never consulted by evidence matching. */
export function authoredEvidenceExamples(node, locale) {
  return evidenceValidationSpecs(node).flatMap(spec => spec.examples?.[locale] || []);
}

export function hasResultBearingValidation(node) {
  return evidenceValidationSpecs(node).some(spec => VALIDATORS[spec?.type]?.provesNumericResult === true);
}

export function matchesStructuralEvidence(node, message, context = {}) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator ? validator.match(message, spec, { ...context, node }) : false;
  });
}

export function matchesStructuralNumericEvidence(node, message, context = {}) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator?.provesNumericResult === true && validator.match(message, spec, context);
  });
}

export function matchesStructuralSetup(node, message) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator ? (validator.setup || validator.match)(message, spec, { requiresNumeric: false }) : false;
  });
}
