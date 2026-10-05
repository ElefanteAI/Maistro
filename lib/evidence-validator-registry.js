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
  equationEvidenceHasEvaluatedNumericPowers,
  expressionEquivalentEvidence,
  relationEquivalentEvidence,
} from './algebraic-equivalence.js';
import { quantityClaimsEvidence, assessQuantityClaim } from './quantity-claim-evidence.js';
import { arithmeticRelationEvidence } from './arithmetic-relation-evidence.js';
import { normalizeUnicode } from './matching.js';
import { numericCollectionEvidence } from './collection-evidence.js';
import { quantityComparisonEvidence } from './quantity-comparison-evidence.js';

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

function bindDeclaredEquationSymbols(message, spec) {
  let boundMessage = String(message || '');
  let boundExpected = String(spec.expected || '');
  const variables = Array.isArray(spec.variables) ? spec.variables.map(value => String(value).toLowerCase()) : [];
  const bindings = Object.entries(spec.symbol_bindings || {});
  // Replace compound functions before simple side/quantity labels.
  bindings.sort(([left], [right]) => Number(right.includes('(')) - Number(left.includes('(')) || right.length - left.length);
  for (const [expression, replacement] of bindings) {
    if (typeof replacement !== 'string') return null;
    let occurrence;
    const functionMatch = /^(sin|cos|tan)\s*\(\s*([A-Z][A-Z0-9]*)\s*\)$/i.exec(expression);
    if (functionMatch) {
      const [, fn, argument] = functionMatch;
      occurrence = new RegExp(`(?<![\\p{L}\\p{N}_])${fn}\\s*\\(\\s*${argument}\\s*\\)`, 'giu');
      boundMessage = boundMessage.replace(occurrence, (found, index) => {
        const before = boundMessage.slice(0, index);
        const trimmed = before.trimEnd();
        const previous = trimmed.slice(-1);
        const priorToken = trimmed.match(/[A-Za-z0-9_]+$/)?.[0].toLowerCase() || '';
        const declaredProduct = priorToken && [...priorToken].every(letter => variables.includes(letter));
        const separated = before.length !== trimmed.length;
        const needsProduct = separated
          ? previous === ')' || /^\d+(?:\.\d+)?$/.test(priorToken) || declaredProduct
          : /[\p{L}\p{N}_)]/u.test(previous);
        return `${needsProduct ? '*' : ''}${replacement}`;
      });
      boundExpected = boundExpected.replace(occurrence, replacement);
      continue;
    } else if (/^[A-Z][A-Z0-9]*$/i.test(expression)) {
      // Superscript powers are operators, not part of a side-name token.
      occurrence = new RegExp(`(?<![A-Za-z0-9_])${expression}(?![A-Za-z0-9_])`, 'giu');
    } else return null;
    boundMessage = boundMessage.replace(occurrence, replacement);
    boundExpected = boundExpected.replace(occurrence, replacement);
  }
  // In standard algebra, adjacent declared one-letter variables mean a
  // product (2bc = 2*b*c), not a new variable named `bc`. Expand only tokens
  // whose every letter is declared in this cartridge validator.
  if (variables.length && variables.every(value => /^[a-z]$/.test(value))) {
    const allowed = new Set(variables);
    const expandProducts = text => text
      .replace(/(\d)([a-z])/gi, '$1*$2')
      .replace(/\b[a-z]{2,}\b/gi, token => {
        const letters = [...token.toLowerCase()];
        return letters.every(letter => allowed.has(letter)) ? letters.join('*') : token;
      });
    boundMessage = expandProducts(boundMessage);
    boundExpected = expandProducts(boundExpected);
  }
  return { message: boundMessage, expected: boundExpected };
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
    setup: (message, spec) => {
      if (spec.required_form !== 'evaluated_numeric_powers') return false;
      const bound = spec.symbol_bindings ? bindDeclaredEquationSymbols(message, spec) : null;
      if (spec.symbol_bindings && !bound) return false;
      const candidateMessage = bound?.message || message;
      const candidateSpec = bound ? { ...spec, expected: bound.expected } : spec;
      return /\d+(?:[.,]\d+)?\s*(?:\^\s*2|²)/u.test(candidateMessage)
        && equationEquivalentEvidence(candidateMessage, candidateSpec);
    },
    match: (message, spec, context) => {
      const bound = spec.symbol_bindings ? bindDeclaredEquationSymbols(message, spec) : null;
      if (spec.symbol_bindings && !bound) return false;
      const candidateMessage = bound?.message || message;
      const candidateSpec = bound ? { ...spec, expected: bound.expected } : spec;
      return (spec.required_form
      ? (spec.required_form === 'zero_side' && equationEvidenceHasZeroSide(candidateMessage, candidateSpec))
        || (spec.required_form === 'expanded' && equationEvidenceIsExpanded(candidateMessage, candidateSpec))
        || (spec.required_form === 'isolated_variable' && equationEvidenceHasIsolatedVariable(candidateMessage, candidateSpec))
        || (spec.required_form === 'evaluated_numeric_powers'
          && equationEvidenceHasEvaluatedNumericPowers(candidateMessage, candidateSpec))
      : equationEquivalentEvidence(candidateMessage, candidateSpec)) || completeRootSetEvidence(candidateMessage, candidateSpec, context);
    },
  },
  quantity_claims: {
    capability: 'multi_quantity_claims',
    provesNumericResult: true,
    match: (message, spec, context) => quantityClaimsEvidence(message, spec, context),
  },
  quantity_comparison: {
    capability: 'quantity_relationship',
    provesNumericResult: true,
    match: (message, spec) => quantityComparisonEvidence(message, spec),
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
  return evidenceValidationSpecs(node).some(spec => VALIDATORS[spec?.type]?.provesNumericResult === true
    || (spec?.type === 'equation_equivalence' && spec.proves_numeric_result === true));
}

export function matchesStructuralEvidence(node, message, context = {}) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator ? validator.match(message, spec, { ...context, node }) : false;
  });
}

export function matchesStructuralNumericEvidence(node, message, context = {}) {
  const specs = evidenceValidationSpecs(node);
  // A later explicitly wrong claim for this named result cannot be laundered by
  // an earlier correct-looking equation or a correct endpoint elsewhere in the
  // same turn. Preserve correct evidence for other quantities; this veto is
  // scoped to the numeric result owned by this node.
  const contradictsOwnedClaim = specs.filter(spec => spec?.type === 'quantity_claims')
    .some(spec => (spec.claims || []).some(claim => {
      const assessed = assessQuantityClaim(message, claim);
      return assessed.found && !assessed.valid;
    }));
  if (contradictsOwnedClaim) return false;
  return specs.some((spec) => {
    const validator = VALIDATORS[spec?.type];
    const provesResult = validator?.provesNumericResult === true
      || (spec?.type === 'equation_equivalence' && spec.proves_numeric_result === true);
    return provesResult && validator.match(message, spec, context);
  });
}

export function matchesStructuralSetup(node, message) {
  return evidenceValidationSpecs(node).some((spec) => {
    const validator = VALIDATORS[spec?.type];
    return validator ? (validator.setup || validator.match)(message, spec, { requiresNumeric: false }) : false;
  });
}
