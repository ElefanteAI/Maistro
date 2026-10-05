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
import { expressionEquivalentEvidence } from './algebraic-equivalence.js';
import { quantityComparisonSpecError } from './quantity-comparison-evidence.js';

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

const PROBLEM_CONTRACT_LOCALES = ['en', 'fr'];

function localizedLeaves(value, at, failAt) {
  if (value && typeof value === 'object' && !Array.isArray(value)
    && PROBLEM_CONTRACT_LOCALES.every(locale => typeof value[locale] === 'string' && value[locale].trim())) return;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    failAt(at, 'must be a non-empty {en, fr} pair or a structured object');
  }
  for (const [key, child] of Object.entries(value)) localizedLeaves(child, `${at}.${key}`, failAt);
}

/** Validate the generic source-authoritative six-section v7 contract. */
export function problemContractV7Error(contract) {
  const errors = [];
  const failAt = (at, message) => errors.push(`${at} ${message}`);
  if (!contract || typeof contract !== 'object' || Array.isArray(contract)) return 'problem_contract must be an object';
  const sections = ['identity_source', 'mathematical_problem', 'learning_objectives', 'transformations', 'learner_questions', 'assessment'];
  if (Object.keys(contract).some(key => !sections.includes(key)) || sections.some(key => !Object.hasOwn(contract, key))) {
    return `problem_contract must contain exactly ${sections.join(', ')}`;
  }
  const identity = contract.identity_source;
  if (typeof identity?.question_id !== 'string' || !identity.question_id.trim() || identity?.cartridge_version !== '7.0.0') failAt('identity_source', 'requires a question ID and explicit cartridge version 7.0.0');
  for (const kind of ['prompt', 'solution']) {
    const ref = identity?.sources?.[kind];
    if (!ref || typeof ref.path !== 'string' || !ref.path.trim() || typeof ref.locator !== 'string' || !ref.locator.trim() || !/^[a-f0-9]{64}$/i.test(String(ref.sha256 || ''))) failAt(`identity_source.sources.${kind}`, 'requires path, locator, and SHA-256');
  }
  const problem = contract.mathematical_problem;
  if (typeof problem?.source_expression !== 'string' || !problem.source_expression.trim() || typeof problem?.expanded_result !== 'string' || !problem.expanded_result.trim()) failAt('mathematical_problem', 'requires a source expression and expected result');
  if (!Array.isArray(problem?.variables) || !problem.variables.length || problem.variables.some(variable => !/^[a-z][a-z0-9_]*$/i.test(variable))) failAt('mathematical_problem.variables', 'must declare valid variables');
  if (problem?.equivalence_contract !== 'polynomial_equivalence' || problem?.required_form !== 'expanded') failAt('mathematical_problem', 'requires the supported polynomial_equivalence capability and expanded form');
  if (!expressionEquivalentEvidence(problem?.source_expression || '', { type: 'expression_equivalence', expected: problem?.expanded_result || '', variables: problem?.variables || [] })) failAt('mathematical_problem.expanded_result', 'must be algebraically equivalent to the source expression');
  const choiceIds = new Set();
  for (const choice of problem?.choices || []) {
    if (typeof choice.id !== 'string' || !choice.id.trim() || choiceIds.has(choice.id)) failAt('mathematical_problem.choices', 'choice IDs must be non-empty and unique');
    choiceIds.add(choice.id);
  }
  if (!Array.isArray(problem?.choices) || problem.choices.length < 2 || typeof problem.matching_choice_id !== 'string' || !problem.choices.some(choice => choice.id === problem.matching_choice_id && expressionEquivalentEvidence(choice.expression || '', { type: 'expression_equivalence', expected: problem.expanded_result, variables: problem.variables }))) failAt('mathematical_problem.choices', 'must include a declared matching choice algebraically equivalent to the expected result');
  if (!Array.isArray(problem?.relationships) || !problem.relationships.length) failAt('mathematical_problem.relationships', 'must declare source-grounded relationships');
  for (const [index, relationship] of (problem?.relationships || []).entries()) {
    if (!relationship.id || !relationship.input || !relationship.output || !relationship.source_reference || !['source_solution', 'authored_extension'].includes(relationship.origin) || !Array.isArray(relationship.variables) || !relationship.variables.length) failAt(`mathematical_problem.relationships[${index}]`, 'requires id, input, output, source_reference, origin, and variables');
  }
  if (!(problem?.relationships || []).some(relationship => relationship.role === 'source_result'
    && expressionEquivalentEvidence(relationship.input || '', { type: 'expression_equivalence', expected: problem.source_expression, variables: problem.variables || [] })
    && expressionEquivalentEvidence(relationship.output || '', { type: 'expression_equivalence', expected: problem.expanded_result, variables: problem.variables || [] }))) failAt('mathematical_problem.relationships', 'must include the complete source-result relationship');
  for (const [index, relationship] of (problem?.relationships || []).entries()) {
    if (!expressionEquivalentEvidence(relationship.input || '', { type: 'expression_equivalence', expected: relationship.output || '', variables: relationship.variables || [] })) failAt(`mathematical_problem.relationships[${index}]`, 'input and output must be algebraically equivalent');
    if (relationship.origin === 'authored_extension' && relationship.source_reference !== 'added_general_math') failAt(`mathematical_problem.relationships[${index}].source_reference`, 'authored extensions must be explicitly labeled added_general_math');
  }
  const objectives = contract.learning_objectives;
  if (!Array.isArray(objectives?.items) || !objectives.items.length) failAt('learning_objectives.items', 'must contain mathematical learning objectives');
  if ((objectives?.items || []).some(item => /worksheet|foil|first.*outer|inner.*last/i.test(JSON.stringify(item)))) failAt('learning_objectives.items', 'must describe mathematical learning, not worksheet operations');
  if (!Array.isArray(contract.transformations?.items) || !contract.transformations.items.length) failAt('transformations.items', 'must contain connected official transformations');
  const relationshipById = new Map((problem?.relationships || []).map(relationship => [relationship.id, relationship]));
  const transformationById = new Map((contract.transformations?.items || []).map(item => [item.id, item]));
  for (const [index, item] of (contract.transformations?.items || []).entries()) {
    const relationship = relationshipById.get(item.relationship_id);
    if (typeof item.id !== 'string' || !item.id.trim() || !relationship || item.origin !== relationship.origin) failAt(`transformations.items[${index}]`, 'must identify an existing relationship and preserve its origin');
  }
  for (const [index, observation] of (objectives?.observations || []).entries()) {
    const supportIds = observation.support_transformation_ids;
    if (supportIds === undefined) continue;
    const at = `learning_objectives.observations[${index}].support_transformation_ids`;
    if (!Array.isArray(supportIds) || !supportIds.length || supportIds.some(id => typeof id !== 'string' || !id.trim())
      || new Set(supportIds).size !== supportIds.length) {
      failAt(at, 'must be an ordered non-empty list of unique transformation IDs');
      continue;
    }
    if (supportIds.at(-1) !== observation.transformation_id) failAt(at, 'must end with the observation transformation_id');
    for (const id of supportIds) {
      const transform = transformationById.get(id);
      if (!transform || transform.origin !== 'source_solution') failAt(at, `must reference official source transformations; unsupported ID ${id}`);
    }
  }
  if (!Array.isArray(contract.learner_questions?.items) || !contract.learner_questions.items.length) failAt('learner_questions.items', 'must contain vetted learner questions');
  const questionIds = new Set();
  for (const [index, item] of (contract.learner_questions?.items || []).entries()) {
    if (typeof item.id !== 'string' || !item.id.trim() || questionIds.has(item.id)) failAt(`learner_questions.items[${index}].id`, 'must be non-empty and unique');
    questionIds.add(item.id);
    if (!['added_general_math', 'source_solution'].includes(item.origin)) failAt(`learner_questions.items[${index}].origin`, 'must declare source_solution or added_general_math');
    if (!item.trigger_phrases || !Array.isArray(item.trigger_phrases.en) || !item.trigger_phrases.en.length
      || !item.trigger_phrases.en.every(phrase => typeof phrase === 'string' && phrase.trim())
      || !Array.isArray(item.trigger_phrases.fr) || !item.trigger_phrases.fr.length
      || !item.trigger_phrases.fr.every(phrase => typeof phrase === 'string' && phrase.trim())) {
      failAt(`learner_questions.items[${index}].trigger_phrases`, 'must provide non-empty authored EN/FR routing phrases');
    }
  }
  if (!contract.assessment?.correct_solution || !contract.assessment?.reasoning || !contract.assessment?.help || !contract.assessment?.open_concerns) failAt('assessment', 'must separate correct solution, reasoning, help, and open concerns');
  const localizedPaths = [
    ['identity_source', 'material_boundary'],
    ['mathematical_problem', 'displayed_problem'],
    ['assessment', 'correct_solution'], ['assessment', 'reasoning'], ['assessment', 'help'], ['assessment', 'open_concerns'],
    ['assessment', 'route_label'],
  ];
  for (const path of localizedPaths) {
    let value = contract;
    for (const key of path) value = value?.[key];
    localizedLeaves(value, `problem_contract.${path.join('.')}`, failAt);
  }
  const itemTextFields = {
    learning_objectives: ['text'],
    transformations: ['before', 'after', 'justification', 'help'],
    learner_questions: ['question', 'context', 'source_fact'],
  };
  for (const [section, fields] of Object.entries(itemTextFields)) {
    const items = contract[section]?.items;
    if (!Array.isArray(items)) continue;
    items.forEach((item, index) => fields.forEach(field => localizedLeaves(item?.[field], `problem_contract.${section}.items[${index}].${field}`, failAt)));
  }
  for (const [index, item] of (contract.learner_questions?.items || []).entries()) {
    if (item?.student_help !== undefined) {
      const at = `problem_contract.learner_questions.items[${index}].student_help`;
      const value = item.student_help;
      if (!value || typeof value !== 'object' || Array.isArray(value)) failAt(at, 'must be a non-empty {en, fr} pair');
      for (const locale of PROBLEM_CONTRACT_LOCALES) {
        if (typeof value?.[locale] !== 'string' || !value[locale].trim()) failAt(`${at}.${locale}`, 'must be a non-empty string');
      }
    }
  }
  for (const [index, choice] of (problem?.choices || []).entries()) localizedLeaves(choice?.display, `problem_contract.mathematical_problem.choices[${index}].display`, failAt);
  return errors.length ? errors.join('; ') : null;
}

/** Derive the existing shared engine views only for an explicitly versioned v7 contract. */
export function normalizeProblemContractV7(cartridge, source = 'cartridge') {
  if (!Object.hasOwn(cartridge || {}, 'problem_contract')) return cartridge;
  if (typeof cartridge.question_id !== 'string' || !cartridge.question_id.trim() || cartridge.cartridge_version !== '7.0.0') fail(source, 'problem_contract requires a non-empty question_id and cartridge_version 7.0.0');
  const contract = cartridge.problem_contract;
  const issue = problemContractV7Error(contract);
  if (issue) fail(source, issue);
  if (contract.identity_source.question_id !== cartridge.question_id || contract.identity_source.cartridge_version !== cartridge.cartridge_version) fail(source, 'problem_contract identity must match the cartridge question_id and version');
  const problem = contract.mathematical_problem;
  const answer = problem.choices.find(choice => choice.id === problem.matching_choice_id);
  if (cartridge.final_answer !== undefined && cartridge.final_answer !== answer.id) fail(source, 'legacy final_answer conflicts with problem_contract.matching_choice_id');
  for (const [index, route] of (cartridge.solution_routes || []).entries()) {
    const legacyResult = route?.evidence_requirements?.find(requirement => requirement?.type === 'expression_equivalence');
    if (!legacyResult || !expressionEquivalentEvidence(legacyResult.expected || '', { type: 'expression_equivalence', expected: problem.expanded_result, variables: problem.variables })) {
      fail(source, `legacy solution_routes[${index}] conflicts with problem_contract mathematical result`);
    }
  }
  const byRelationship = new Map(problem.relationships.map(relationship => [relationship.id, relationship]));
  const concepts = Object.fromEntries(Object.entries(cartridge.concepts || {}).map(([id, concept]) => [id, { ...concept }]));
  for (const observation of contract.learning_objectives.observations || []) {
    const relationship = byRelationship.get(observation.relationship_id);
    if (!relationship || !concepts[observation.concept_id]) fail(source, `learning_objectives.observations references an unknown concept or relationship: ${observation.concept_id}/${observation.relationship_id}`);
    if (observation.evidence_type !== 'expression_equivalence') continue;
    const oldExpected = concepts[observation.concept_id].evidence_validations?.find(spec => spec?.type === 'expression_equivalence')?.expected;
    if (oldExpected && !expressionEquivalentEvidence(oldExpected, { type: 'expression_equivalence', expected: relationship.output, variables: problem.variables })) fail(source, `legacy concepts.${observation.concept_id} evidence conflicts with problem_contract relationship ${observation.relationship_id}`);
    concepts[observation.concept_id] = {
      ...concepts[observation.concept_id],
      evidence_validations: [{ type: 'expression_equivalence', expected: relationship.output, variables: problem.variables, required_form: 'expanded' }],
    };
  }
  const officialSteps = contract.transformations.items.filter(item => item.origin === 'source_solution');
  const solutionPath = officialSteps.map(item => Object.fromEntries(PROBLEM_CONTRACT_LOCALES.map(locale => [
    locale, `${item.before[locale]} → ${item.after[locale]}. ${item.justification[locale]}`,
  ])));
  const solutionPathBindings = {};
  for (const observation of contract.learning_objectives.observations || []) {
    for (const transformationId of observation.support_transformation_ids || [observation.transformation_id]) {
      const index = officialSteps.findIndex(item => item.id === transformationId);
      if (index >= 0) (solutionPathBindings[observation.concept_id] ||= []).push(index);
    }
  }
  const clarificationResponses = Object.fromEntries(contract.learner_questions.items.map(item => [item.id, {
    ...Object.fromEntries(PROBLEM_CONTRACT_LOCALES.map(locale => [locale, `${item.context[locale]} ${item.source_fact[locale]}`])),
    trigger_phrases: item.trigger_phrases,
  }]));
  const strategyOverview = Object.fromEntries(PROBLEM_CONTRACT_LOCALES.map(locale => [locale, contract.learning_objectives.items.map(item => item.text[locale]).join(' ')]));
  const studentCopyCatalog = [];
  const studentCopyIds = new Set();
  const addStudentCopy = (id, role, sourcePath, text, conceptId = null) => {
    if (!text || !PROBLEM_CONTRACT_LOCALES.every(locale => typeof text[locale] === 'string' && text[locale].trim())) return;
    if (studentCopyIds.has(id)) fail(source, `duplicate student-copy source ID: ${id}`);
    studentCopyIds.add(id);
    studentCopyCatalog.push(Object.freeze({
      id, role, source_id: id, source_path: sourcePath, concept_id: conceptId,
      text: Object.freeze(Object.fromEntries(PROBLEM_CONTRACT_LOCALES.map(locale => [locale, text[locale].trim()]))),
    }));
  };
  for (const item of contract.learner_questions.items) {
    addStudentCopy(`problem_contract.learner_questions.items.${item.id}.student_help`,
      'learner_question_student_help', `problem_contract.learner_questions.items.${item.id}.student_help`,
      item.student_help);
  }
  for (const item of contract.transformations.items) {
    if (item.origin !== 'source_solution' && item.origin !== 'booklet') continue;
    const conceptBindings = (contract.learning_objectives.observations || []).filter(observation => {
      const ids = observation.support_transformation_ids ?? [observation.transformation_id];
      return Array.isArray(ids) && ids.includes(item.id) && ids.at(-1) === observation.transformation_id
        && Object.hasOwn(concepts, observation.concept_id);
    });
    addStudentCopy(`problem_contract.transformations.items.${item.id}.teaching_support`,
      'transformation_help', `problem_contract.transformations.items.${item.id}.help`, item.help,
      conceptBindings.length === 1 ? conceptBindings[0].concept_id : null);
  }
  for (const [conceptId, concept] of Object.entries(concepts)) {
    for (const field of ['recovery_scaffold', 'formula_explanation']) {
      addStudentCopy(`concepts.${conceptId}.${field}`, field,
        `concepts.${conceptId}.${field}`, concept[field], conceptId);
    }
    for (const [misconceptionId, text] of Object.entries(concept.misconceptions || {})) {
      addStudentCopy(`concepts.${conceptId}.misconceptions.${misconceptionId}`, 'misconception_support',
        `concepts.${conceptId}.misconceptions.${misconceptionId}`, text, conceptId);
    }
  }
  solutionPath.forEach((text, index) => addStudentCopy(`solution_path.${index}`, 'source_solution_step',
    `solution_path.${index}`, text,
    Object.entries(solutionPathBindings).find(([, indexes]) => indexes.includes(index))?.[0] || null));
  addStudentCopy('solution_routes.verified_result.completion_explanation', 'correct_solution',
    'problem_contract.assessment.correct_solution', contract.assessment.correct_solution);
  return {
    ...cartridge,
    final_answer: answer.id,
    math_relationships: problem.relationships,
    problem_text: Object.fromEntries(PROBLEM_CONTRACT_LOCALES.map(locale => [
      locale,
      `${problem.displayed_problem[locale]}\n\n${problem.choices.map(choice => `${choice.id}) ${choice.display[locale]}`).join('\n')}`,
    ])),
    strategy_overview: strategyOverview,
    student_copy_catalog: Object.freeze(studentCopyCatalog),
    solution_path: solutionPath,
    solution_path_bindings: solutionPathBindings,
    conversation_anchors: { ...cartridge.conversation_anchors, clarification_responses: clarificationResponses },
    final_answer_explanation: contract.assessment.reasoning,
    concepts,
    solution_routes: [{
      id: 'verified_result', proof_contract: 'expanded_result_and_choice',
      label: contract.assessment.route_label,
      source_expression: problem.source_expression, variables: problem.variables,
      relationships: problem.relationships,
      // Assessment help is reserved for evaluating a claimed mismatch. It is
      // not general route teaching; purpose-specific questions are compiled
      // separately into conversation_anchors above.
      evidence_requirements: [{ type: 'expression_equivalence', expected: problem.expanded_result, variables: problem.variables, required_form: 'expanded' }],
      completion_explanation: contract.assessment.correct_solution,
    }],
  };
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
        if (spec.type === 'quantity_comparison') {
          const error = quantityComparisonSpecError(spec);
          if (error) fail(source, `${conceptId}.evidence_validations[${index}] ${error}`);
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
  cartridge = normalizeProblemContractV7(cartridge, source);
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
