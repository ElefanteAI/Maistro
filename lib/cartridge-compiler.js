import { SUPPORTED_EVIDENCE_VALIDATOR_TYPES } from './evidence-validator-registry.js';
import { solutionCompletionContractError } from './solution-completion.js';
import { sourceCollectionError } from './source-collection.js';
import { quantityTaskContextError } from './quantity-task-context.js';
import { normalizeQuantityTaskAlias } from './quantity-task-subject.js';
import { quantityRelationSpecError } from './quantity-relations.js';
import { rectangleModelError, rectangleEvidenceBindingError } from './rectangle-math-workspace.js';
import { authoredTeachingDeliveryError } from './authored-teaching-selection.js';
import { arithmeticUnit, arithmeticValue } from './arithmetic-relation-evidence.js';
import { cosineLawMisconceptionSpecError } from './cosine-law-claim.js';
import { misconceptionEquationSpecError } from './misconception-equation-evidence.js';

function fail(source, message) {
  throw new Error(`${source}: ${message}`);
}

function requireObject(value, source, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(source, `${field} must be an object`);
  }
}

function requireNonEmptyStringArray(value, source, field) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(source, `${field} must be a non-empty array`);
  }
  if (value.some(item => typeof item !== 'string' || item.trim() === '')) {
    fail(source, `${field} must contain only non-empty strings`);
  }
}

function requireNonEmptyString(value, source, field) {
  if (typeof value !== 'string' || value.trim() === '') fail(source, `${field} must be a non-empty string`);
  if (/^(?:\[?todo\]?|replace_me)\b/i.test(value.trim())) fail(source, `${field} contains an unresolved authoring placeholder`);
}

function requireLocalizedText(value, source, field) {
  requireObject(value, source, field);
  for (const locale of ['en', 'fr']) requireNonEmptyString(value[locale], source, `${field}.${locale}`);
}

function validateFunctionBinding(spec, source, at) {
  if (spec.function_binding === undefined) return;
  if (spec.type !== 'expression_equivalence') {
    fail(source, `${at} is supported only for expression_equivalence`);
  }
  requireObject(spec.function_binding, source, at);
  const fields = Object.keys(spec.function_binding).sort();
  if (fields.length !== 2 || fields[0] !== 'argument' || fields[1] !== 'name') {
    fail(source, `${at} must contain exactly name and argument`);
  }
  requireNonEmptyString(spec.function_binding.name, source, `${at}.name`);
  requireNonEmptyString(spec.function_binding.argument, source, `${at}.argument`);
  const identifier = /^[a-z][a-z0-9_]*$/i;
  if (!identifier.test(spec.function_binding.name) || !identifier.test(spec.function_binding.argument)) {
    fail(source, `${at} name and argument must be algebraic identifiers`);
  }
  if (!Array.isArray(spec.variables) || !spec.variables.includes(spec.function_binding.argument)) {
    fail(source, `${at}.argument must name one of the declared variables`);
  }
  if (spec.variables.includes(spec.function_binding.name)) {
    fail(source, `${at}.name must not also be a declared variable`);
  }
}

export function validateClarificationMetadata(cartridge, source = 'cartridge') {
  for (const [topic, response] of Object.entries(cartridge.conversation_anchors?.clarification_responses || {})) {
    const at = `conversation_anchors.clarification_responses.${topic}`;
    requireObject(response, source, at);
    const supported = new Set(['en', 'fr', 'concept_id', 'variants', 'trigger_phrases', 'trigger_terms']);
    for (const key of Object.keys(response)) if (!supported.has(key)) fail(source, `${at}.${key} is not supported`);
    if (response?.concept_id !== undefined && !Object.hasOwn(cartridge.concepts || {}, response.concept_id)) {
      fail(source, `${at}.concept_id must name an existing concept`);
    }
    if (response?.variants !== undefined) {
      if (!Array.isArray(response.variants) || !response.variants.length) fail(source, `${at}.variants must be a non-empty array`);
      response.variants.forEach((variant, index) => requireLocalizedText(variant, source, `${at}.variants[${index}]`));
    }
    if (response?.trigger_phrases !== undefined) {
      requireObject(response.trigger_phrases, source, `${at}.trigger_phrases`);
      for (const locale of ['en', 'fr']) {
        requireNonEmptyStringArray(response.trigger_phrases[locale], source, `${at}.trigger_phrases.${locale}`);
      }
    }
    if (response.trigger_terms !== undefined) {
      requireObject(response.trigger_terms, source, `${at}.trigger_terms`);
      for (const locale of ['en', 'fr']) {
        const patterns = response.trigger_terms[locale];
        if (!Array.isArray(patterns) || !patterns.length) fail(source, `${at}.trigger_terms.${locale} must be a non-empty array`);
        patterns.forEach((pattern, index) => {
          const where = `${at}.trigger_terms.${locale}[${index}]`;
          requireObject(pattern, source, where);
          if (Object.keys(pattern).some(key => !['all_of', 'one_of_each'].includes(key))) fail(source, `${where} has an unsupported key`);
          if (pattern.all_of === undefined && pattern.one_of_each === undefined) fail(source, `${where} must declare matching terms`);
          if (pattern.all_of !== undefined) requireNonEmptyStringArray(pattern.all_of, source, `${where}.all_of`);
          if (pattern.one_of_each !== undefined) {
            if (!Array.isArray(pattern.one_of_each) || !pattern.one_of_each.length) fail(source, `${where}.one_of_each must be a non-empty array`);
            pattern.one_of_each.forEach((group, groupIndex) =>
              requireNonEmptyStringArray(group, source, `${where}.one_of_each[${groupIndex}]`));
          }
        });
      }
    }
  }
}

function validateAuthoringContract(cartridge, source) {
  requireNonEmptyString(cartridge.cartridge_version, source, 'cartridge_version');
  requireNonEmptyString(cartridge.question_type, source, 'question_type');
  requireLocalizedText(cartridge.question_title, source, 'question_title');
  requireLocalizedText(cartridge.problem_text, source, 'problem_text');
  requireLocalizedText(cartridge.strategy_overview, source, 'strategy_overview');
  requireNonEmptyString(cartridge.final_answer, source, 'final_answer');
  if (cartridge.source_provenance !== undefined) {
    requireObject(cartridge.source_provenance, source, 'source_provenance');
    for (const kind of ['prompt', 'solution']) {
      const evidence = cartridge.source_provenance[kind];
      requireObject(evidence, source, `source_provenance.${kind}`);
      requireNonEmptyString(evidence.path, source, `source_provenance.${kind}.path`);
      requireNonEmptyString(evidence.locator, source, `source_provenance.${kind}.locator`);
      if (!/^[a-f0-9]{64}$/i.test(String(evidence.sha256 || ''))) {
        fail(source, `source_provenance.${kind}.sha256 must be a SHA-256 digest`);
      }
    }
  }

  if (!Array.isArray(cartridge.solution_path) || cartridge.solution_path.length === 0) {
    fail(source, 'solution_path must be a non-empty array');
  }
  cartridge.solution_path.forEach((step, index) =>
    requireLocalizedText(step, source, `solution_path[${index}]`));

  requireObject(cartridge.conversation_anchors, source, 'conversation_anchors');
  requireLocalizedText(cartridge.conversation_anchors.intro_hook, source, 'conversation_anchors.intro_hook');
  const clarifications = cartridge.conversation_anchors.clarification_responses;
  if (clarifications !== undefined) {
    requireObject(clarifications, source, 'conversation_anchors.clarification_responses');
    for (const [topic, response] of Object.entries(clarifications)) {
      requireNonEmptyString(topic, source, 'conversation_anchors.clarification_responses topic');
      requireLocalizedText(response, source, `conversation_anchors.clarification_responses.${topic}`);
    }
  }
  requireObject(cartridge.guardrails, source, 'guardrails');
  requireObject(cartridge.guardrails.leakage_patterns, source, 'guardrails.leakage_patterns');
  for (const locale of ['en', 'fr']) {
    requireNonEmptyStringArray(
      cartridge.guardrails.leakage_patterns[locale],
      source,
      `guardrails.leakage_patterns.${locale}`,
    );
  }

  for (const [conceptId, concept] of Object.entries(cartridge.concepts)) {
    requireObject(concept, source, `concepts.${conceptId}`);
    requireLocalizedText(concept.description, source, `concepts.${conceptId}.description`);
    requireObject(concept.evidence_keywords, source, `concepts.${conceptId}.evidence_keywords`);
    for (const locale of ['en', 'fr']) {
      requireNonEmptyStringArray(
        concept.evidence_keywords[locale],
        source,
        `concepts.${conceptId}.evidence_keywords.${locale}`,
      );
    }
    requireLocalizedText(concept.formula_explanation, source, `concepts.${conceptId}.formula_explanation`);
    if (concept.recovery_scaffold !== undefined) {
      requireLocalizedText(concept.recovery_scaffold, source, `concepts.${conceptId}.recovery_scaffold`);
    }
    if (concept.proportion_validation !== undefined) {
      requireObject(concept.proportion_validation, source, `concepts.${conceptId}.proportion_validation`);
      const type = concept.proportion_validation.type;
      if (!['sine_law', 'trig_ratio', 'product_formula', 'solve_relation'].includes(type)) {
        fail(source, `concepts.${conceptId}.proportion_validation.type is unsupported: ${String(type)}`);
      }
    }
    if (concept.evidence_validations !== undefined) {
      if (!Array.isArray(concept.evidence_validations) || concept.evidence_validations.length === 0) {
        fail(source, `concepts.${conceptId}.evidence_validations must be a non-empty array`);
      }
      concept.evidence_validations.forEach((spec, index) => {
        requireObject(spec, source, `concepts.${conceptId}.evidence_validations[${index}]`);
        if (spec.examples !== undefined) {
          requireObject(spec.examples, source, `${conceptId}.evidence_validations[${index}].examples`);
          for (const locale of ['en', 'fr']) requireNonEmptyStringArray(spec.examples[locale], source, `${conceptId}.examples.${locale}`);
        }
        if (!SUPPORTED_EVIDENCE_VALIDATOR_TYPES.includes(spec.type)) {
          fail(source, `concepts.${conceptId}.evidence_validations[${index}].type is unsupported: ${String(spec.type)}`);
        }
        if (spec.type === 'numeric_collection') {
          if (!Array.isArray(spec.values) || spec.values.length < 2 || !spec.values.every(Number.isFinite)
            || !['identity', 'absolute'].includes(spec.transform)
            || !['transformed_values', 'ascending_order'].includes(spec.claim)) {
            fail(source, `${conceptId}.numeric_collection requires finite values, transform and claim`);
          }
          if (spec.labels !== undefined && (!Array.isArray(spec.labels) || spec.labels.length !== spec.values.length
            || !spec.labels.every(Number.isFinite) || new Set(spec.labels).size !== spec.labels.length)) {
            fail(source, `${conceptId}.numeric_collection labels must be unique numeric identities matching values`);
          }
          if (spec.claim === 'ascending_order' && new Set(spec.values.map(v => spec.transform === 'absolute' ? Math.abs(v) : v)).size !== spec.values.length) {
            fail(source, `${conceptId}.numeric_collection ties need an explicitly supported ordering contract`);
          }
        }
        if (['expression_equivalence', 'equation_equivalence', 'relation_equivalence'].includes(spec.type)) {
          requireNonEmptyString(spec.expected, source, `concepts.${conceptId}.evidence_validations[${index}].expected`);
          if (spec.variables !== undefined) {
            requireNonEmptyStringArray(spec.variables, source, `concepts.${conceptId}.evidence_validations[${index}].variables`);
          }
        }
        if (spec.symbol_bindings !== undefined) {
          const at = `concepts.${conceptId}.evidence_validations[${index}].symbol_bindings`;
          if (spec.type !== 'equation_equivalence'
            || (spec.required_form !== undefined && spec.required_form !== 'evaluated_numeric_powers')) {
            fail(source, `${at} supports required_form only for evaluated_numeric_powers equations`);
          }
          requireObject(spec.symbol_bindings, source, at);
          const entries = Object.entries(spec.symbol_bindings);
          if (!entries.length) fail(source, `${at} must not be empty`);
          for (const [expression, replacement] of entries) {
            const isTrigExpression = /^(?:sin|cos|tan)\s*\(\s*[A-Z][A-Z0-9]*\s*\)$/i.test(expression);
            const isSymbol = /^[A-Z][A-Z0-9]*$/i.test(expression);
            if (!isTrigExpression && !isSymbol) {
              fail(source, `${at} keys must be simple declared symbols or trig expressions such as cos(BAC)`);
            }
            const isNumeric = typeof replacement === 'string' && /^-?\d+(?:\.\d+)?$/.test(replacement);
            const isDeclaredVariable = typeof replacement === 'string' && /^[a-z][a-z0-9_]*$/i.test(replacement)
              && Array.isArray(spec.variables) && spec.variables.includes(replacement)
              && new RegExp(`(?<![A-Za-z0-9_])${replacement}(?![A-Za-z0-9_])`, 'i').test(spec.expected);
            if (!isNumeric && !isDeclaredVariable) {
              fail(source, `${at}.${expression} must map to a numeric literal or a declared variable used in expected`);
            }
          }
        }
        if (spec.proves_numeric_result !== undefined) {
          if (spec.proves_numeric_result !== true || spec.type !== 'equation_equivalence' || !concept.numeric_validation) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].proves_numeric_result requires a numeric-validated equation proof`);
          }
        }
        if (spec.required_form !== undefined) {
          const supportedForm = (spec.type === 'equation_equivalence' && ['zero_side', 'expanded', 'isolated_variable', 'evaluated_numeric_powers'].includes(spec.required_form))
            || (spec.type === 'expression_equivalence' && ['authored_factorization', 'expanded'].includes(spec.required_form));
          if (!supportedForm) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].required_form is unsupported for ${spec.type}`);
          }
          if (spec.required_form === 'authored_factorization') {
            requireNonEmptyStringArray(spec.accepted_forms, source, `concepts.${conceptId}.evidence_validations[${index}].accepted_forms`);
          }
        }
        if (spec.type === 'arithmetic_relation') {
          if (!['add', 'subtract', 'multiply', 'divide', '+', '-', '*', '/'].includes(spec.operator)) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].operator is unsupported`);
          }
          if (!Array.isArray(spec.operands) || spec.operands.length !== 2 || spec.operands.some(value => !Number.isFinite(Number(value)))) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].operands must contain exactly two numbers`);
          }
          if (!Number.isFinite(Number(spec.result))) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].result must be numeric`);
          }
          const calculated = arithmeticValue(spec.operator, ...spec.operands.map(Number));
          if (!Number.isFinite(calculated) || Math.abs(calculated - Number(spec.result)) > Math.max(1e-9, Number(spec.tolerance || 0))) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}] declares an incorrect arithmetic relationship`);
          }
          if (spec.operand_units !== undefined || spec.result_unit !== undefined) {
            const validUnit = unit => typeof unit === 'string' && /^(?:l|h|min|s|cm|mm|km|m)(?:\/(?:h|min|s))?$/.test(arithmeticUnit(unit));
            if (!Array.isArray(spec.operand_units) || spec.operand_units.length !== 2
              || !spec.operand_units.every(validUnit) || !validUnit(spec.result_unit)) {
              fail(source, `concepts.${conceptId}.evidence_validations[${index}] requires two supported operand_units and a result_unit`);
            }
          }
          if (spec.context_aliases !== undefined) {
            requireNonEmptyStringArray(spec.context_aliases, source, `concepts.${conceptId}.evidence_validations[${index}].context_aliases`);
          }
          for (const toleranceField of ['tolerance', 'operand_tolerance']) {
            if (spec[toleranceField] !== undefined && (!Number.isFinite(Number(spec[toleranceField])) || Number(spec[toleranceField]) < 0)) {
              fail(source, `concepts.${conceptId}.evidence_validations[${index}].${toleranceField} must be a non-negative number`);
            }
          }
          if (concept.numeric_validation && Math.abs(Number(spec.result) - Number(concept.numeric_validation.expected)) > Number(spec.tolerance || 0)) {
            fail(source, `concepts.${conceptId}.evidence_validations[${index}].result must match numeric_validation.expected`);
          }
        }
      });
    }
    if (concept.rational_form_validation !== undefined) {
      requireObject(concept.rational_form_validation, source, `concepts.${conceptId}.rational_form_validation`);
      const type = concept.rational_form_validation.type;
      if (type !== 'factored_fraction') {
        fail(source, `concepts.${conceptId}.rational_form_validation.type is unsupported: ${String(type)}`);
      }
    }
    if (concept.numeric_validation !== undefined) {
      requireObject(concept.numeric_validation, source, `concepts.${conceptId}.numeric_validation`);
      if (!Number.isFinite(Number(concept.numeric_validation.expected))) {
        fail(source, `concepts.${conceptId}.numeric_validation.expected must be numeric`);
      }
      if (!Number.isFinite(Number(concept.numeric_validation.tolerance)) || Number(concept.numeric_validation.tolerance) < 0) {
        fail(source, `concepts.${conceptId}.numeric_validation.tolerance must be a non-negative number`);
      }
      if (concept.numeric_validation.continuation_aliases !== undefined) {
        requireNonEmptyStringArray(
          concept.numeric_validation.continuation_aliases,
          source,
          `concepts.${conceptId}.numeric_validation.continuation_aliases`,
        );
      }
    }
    if (concept.validation_pattern !== undefined) {
      requireNonEmptyString(concept.validation_pattern, source, `concepts.${conceptId}.validation_pattern`);
      try { new RegExp(concept.validation_pattern); }
      catch { fail(source, `concepts.${conceptId}.validation_pattern must be a valid regular expression`); }
    }
  }
}

export function compileCartridge(cartridge, { source = 'cartridge', strict = false } = {}) {
  requireObject(cartridge, source, 'cartridge');
  const teachingDeliveryError = authoredTeachingDeliveryError(cartridge.teaching_delivery);
  if (teachingDeliveryError) fail(source, teachingDeliveryError);

  const questionId = String(cartridge.question_id || '').trim();
  if (!questionId) fail(source, 'missing question_id');

  requireObject(cartridge.concepts, source, 'concepts');
  if (!Array.isArray(cartridge.concept_order) || cartridge.concept_order.length === 0) {
    fail(source, 'concept_order must be a non-empty array');
  }

  const conceptIds = Object.keys(cartridge.concepts);
  const orderedIds = new Set();
  for (const conceptId of cartridge.concept_order) {
    if (orderedIds.has(conceptId)) fail(source, `duplicate concept_order entry: ${conceptId}`);
    orderedIds.add(conceptId);
    if (!Object.hasOwn(cartridge.concepts, conceptId)) {
      fail(source, `concept_order references missing concept: ${conceptId}`);
    }
  }

  for (const conceptId of conceptIds) {
    if (!orderedIds.has(conceptId)) {
      fail(source, `concept is unreachable because it is absent from concept_order: ${conceptId}`);
    }
    const concept = cartridge.concepts[conceptId];
    if (concept.misconception_equations !== undefined) {
      const error = misconceptionEquationSpecError(concept.misconception_equations, concept, cartridge);
      if (error) fail(source, `concepts.${conceptId}: ${error}`);
    }
    if (concept.misconception_math !== undefined) {
      if (!Array.isArray(concept.misconception_math) || concept.misconception_math.length === 0) {
        fail(source, `concepts.${conceptId}.misconception_math must be a non-empty array`);
      }
      const seenMisconceptions = new Set();
      for (const [index, rule] of concept.misconception_math.entries()) {
        const error = cosineLawMisconceptionSpecError(rule, concept);
        if (error) fail(source, `concepts.${conceptId}.misconception_math[${index}] ${error}`);
        if (seenMisconceptions.has(rule.key)) fail(source, `concepts.${conceptId}.misconception_math duplicates ${rule.key}`);
        seenMisconceptions.add(rule.key);
      }
    }
    const sourceCollectionIssue = sourceCollectionError(cartridge, concept);
    if (sourceCollectionIssue) fail(source, `concepts.${conceptId}: ${sourceCollectionIssue}`);
    const quantityAliasOwners = new Map();
    for (const [validationIndex, spec] of (Array.isArray(concept.evidence_validations) ? concept.evidence_validations : []).entries()) {
      validateFunctionBinding(
        spec,
        source,
        `concepts.${conceptId}.evidence_validations[${validationIndex}].function_binding`,
      );
      if (spec?.type !== 'quantity_claims') continue;
      if (!Array.isArray(spec.claims) || !spec.claims.length) fail(source, `${conceptId}.quantity_claims.claims must be a non-empty array`);
      for (const [claimIndex, claim] of spec.claims.entries()) {
        const owner = `${validationIndex}:${claimIndex}`;
        requireObject(claim, source, `${conceptId}.quantity_claims.claims[${claimIndex}]`);
        requireNonEmptyStringArray(claim?.aliases, source, `${conceptId}.quantity_claims.aliases`);
        if (!Number.isFinite(claim.expected)) fail(source, `${conceptId}.quantity_claims.expected must be numeric`);
        if (!Number.isFinite(claim.tolerance ?? 0) || (claim.tolerance ?? 0) < 0) fail(source, `${conceptId}.quantity_claims.tolerance must be a non-negative number`);
        for (const alias of claim.aliases) {
          const name = normalizeQuantityTaskAlias(alias);
          if (!name || (quantityAliasOwners.has(name) && quantityAliasOwners.get(name) !== owner)) {
            fail(source, `concepts.${conceptId}: ambiguous alias "${alias}" is empty or identifies multiple quantities`);
          }
          quantityAliasOwners.set(name, owner);
        }
        const taskContextIssue = quantityTaskContextError(cartridge, claim);
        if (taskContextIssue) {
          fail(source, `concepts.${conceptId}.evidence_validations[${validationIndex}].claims[${claimIndex}]: ${taskContextIssue}`);
        }
      }
      const relationIssue = quantityRelationSpecError(spec);
      if (relationIssue) fail(source, `concepts.${conceptId}.evidence_validations[${validationIndex}]: ${relationIssue}`);
    }
    const dependencies = concept?.depends_on;
    if (!Array.isArray(dependencies)) fail(source, `${conceptId}.depends_on must be an array`);
    const seenDependencies = new Set();
    for (const dependencyId of dependencies) {
      if (seenDependencies.has(dependencyId)) {
        fail(source, `${conceptId} has duplicate dependency: ${dependencyId}`);
      }
      seenDependencies.add(dependencyId);
      if (!Object.hasOwn(cartridge.concepts, dependencyId)) {
        fail(source, `${conceptId} depends on missing concept: ${dependencyId}`);
      }
    }

    if (concept.prompt_boundary !== undefined) {
      requireObject(concept.prompt_boundary, source, `${conceptId}.prompt_boundary`);
      const blockedTerms = concept.prompt_boundary.blocked_terms;
      requireObject(blockedTerms, source, `${conceptId}.prompt_boundary.blocked_terms`);
      for (const locale of ['en', 'fr']) {
        requireNonEmptyStringArray(
          blockedTerms[locale],
          source,
          `${conceptId}.prompt_boundary.blocked_terms.${locale}`,
        );
        const requiredGroups = concept.prompt_boundary.required_term_groups?.[locale];
        if (requiredGroups !== undefined) {
          if (!Array.isArray(requiredGroups) || requiredGroups.length === 0) {
            fail(source, `${conceptId}.prompt_boundary.required_term_groups.${locale} must be a non-empty array`);
          }
          requiredGroups.forEach((group, index) => requireNonEmptyStringArray(
            group,
            source,
            `${conceptId}.prompt_boundary.required_term_groups.${locale}[${index}]`,
          ));
        }
      }
    }
  }

  const visited = new Set();
  const active = new Set();
  const path = [];
  function visit(conceptId) {
    if (active.has(conceptId)) {
      const cycleStart = path.indexOf(conceptId);
      fail(source, `dependency cycle: ${[...path.slice(cycleStart), conceptId].join(' -> ')}`);
    }
    if (visited.has(conceptId)) return;

    active.add(conceptId);
    path.push(conceptId);
    for (const dependencyId of cartridge.concepts[conceptId].depends_on) visit(dependencyId);
    path.pop();
    active.delete(conceptId);
    visited.add(conceptId);
  }

  for (const conceptId of cartridge.concept_order) visit(conceptId);
  if (cartridge.evidence_implications !== undefined) {
    if (!Array.isArray(cartridge.evidence_implications)) fail(source, 'evidence_implications must be an array');
    const seenImplications = new Set();
    const dependsOn = (childId, ancestorId, seen = new Set()) => {
      if (childId === ancestorId) return true;
      if (seen.has(childId)) return false;
      seen.add(childId);
      return (cartridge.concepts[childId]?.depends_on || [])
        .some(dependencyId => dependsOn(dependencyId, ancestorId, seen));
    };
    cartridge.evidence_implications.forEach((entry, index) => {
      requireObject(entry, source, `evidence_implications[${index}]`);
      const child = String(entry.child || '');
      const parent = String(entry.parent || '');
      if (!Object.hasOwn(cartridge.concepts, child) || !Object.hasOwn(cartridge.concepts, parent)) {
        fail(source, `evidence_implications[${index}] references a missing concept`);
      }
      if (!dependsOn(child, parent)) {
        fail(source, `evidence_implications[${index}] child must depend on parent`);
      }
      const key = `${child}->${parent}`;
      if (seenImplications.has(key)) fail(source, `duplicate evidence implication: ${key}`);
      seenImplications.add(key);
    });
  }
  const mathModelIssue = rectangleModelError(cartridge) || rectangleEvidenceBindingError(cartridge);
  if (mathModelIssue) fail(source, mathModelIssue);
  const completionIssue = solutionCompletionContractError(cartridge);
  if (completionIssue) fail(source, completionIssue);
  validateClarificationMetadata(cartridge, source);
  if (strict) validateAuthoringContract(cartridge, source);
  return cartridge;
}

export function compileCartridgeBank(entries, { strict = true } = {}) {
  if (!Array.isArray(entries)) throw new Error('cartridge bank must be an array');

  const sourcesByQuestionId = new Map();
  return entries.map(({ cartridge, source = 'cartridge' }) => {
    const compiled = compileCartridge(cartridge, { source, strict });
    const questionId = compiled.question_id.trim();
    if (sourcesByQuestionId.has(questionId)) {
      fail(source, `duplicate question_id: ${questionId} (already declared by ${sourcesByQuestionId.get(questionId)})`);
    }
    sourcesByQuestionId.set(questionId, source);
    return compiled;
  });
}
