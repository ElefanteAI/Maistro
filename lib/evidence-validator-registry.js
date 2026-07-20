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
  expressionEquivalentEvidence,
  relationEquivalentEvidence,
} from './algebraic-equivalence.js';
import { quantityClaimsEvidence } from './quantity-claim-evidence.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';

function equationHasRequiredForm(message, requiredForm) {
  if (!requiredForm) return true;
  if (requiredForm !== 'zero_side') return false;
  const parts = String(message ?? '').replace(/,/g, '.').split('=').map(part => part.trim());
  if (parts.length !== 2) return false;
  const isZero = side => /^\(?\s*[+-]?0+(?:\.0+)?\s*\)?$/.test(side);
  return isZero(parts[0]) || isZero(parts[1]);
}

function expressionHasRequiredForm(message, spec) {
  if (!spec.required_form) return true;
  if (spec.required_form !== 'authored_factorization') return false;
  const compact = value => String(value ?? '')
    .toLowerCase().replace(/[−–—]/g, '-').replace(/[×·*\s]/g, '');
  const candidate = compact(message);
  return Array.isArray(spec.accepted_forms)
    && spec.accepted_forms.some(form => candidate.includes(compact(form)));
}

const VALIDATORS = Object.freeze({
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
    match: (message, spec) => expressionHasRequiredForm(message, spec)
      && expressionEquivalentEvidence(message, spec),
  },
  equation_equivalence: {
    capability: 'equation_equivalence',
    match: (message, spec) => equationHasRequiredForm(message, spec.required_form)
      && equationEquivalentEvidence(message, spec),
  },
  quantity_claims: {
    capability: 'multi_quantity_claims',
    match: (message, spec) => quantityClaimsEvidence(message, spec),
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

export function matchesStructuralEvidence(node, message, context = {}) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator ? validator.match(message, spec, context) : false;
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
