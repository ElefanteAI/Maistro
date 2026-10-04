import { createHash } from 'node:crypto';
import {
  algebraicEvidenceClaims,
  expressionEquivalentEvidence,
  expressionHasRequiredFormClaim,
} from './algebraic-equivalence.js';
import { conceptHasEvidence, finalAnswerLetter, studentMatchesFinalAnswer } from './concept-evidence.js';
import { independentEvidenceText } from './evidence-provenance.js';
import { DEFAULT_LOCALE, pick } from './i18n.js';
import { numericValueMatch } from './matching.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';
import { matchesStructuralNumericEvidence } from './evidence-validator-registry.js';
import { quantityAssertionText } from './quantity-claim-evidence.js';
import { assessLearnerMathTurn } from './learner-math-assessment.js';
import { evaluateExactPolynomialRelation } from './learner-math-assessment.js';
import { explicitCompletedCalculation } from './learner-math-assessment.js';

const RECEIPT_SCHEMA = 'maestro.solution-completion.v1';
const SNAPSHOT_SCHEMA = 'maestro.solution-completion.snapshot.v1';
const SUPPORTED_FORMS = new Set(['expanded_square', 'expanded']);
const SUPPORTED_ROUTE_FOLLOWUP_INTENTS = new Set(['derivation_detail', 'method_necessity']);
const NUMERIC_REQUIREMENT_TYPE = 'concept_numeric_result';
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableValue(value[key])]));
}

function sha256(value) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(stableValue(value));
  return createHash('sha256').update(serialized).digest('hex');
}

function localizedPair(value) {
  return Boolean(value && typeof value === 'object'
    && typeof value.en === 'string' && value.en.trim()
    && typeof value.fr === 'string' && value.fr.trim());
}

function sameVariables(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((value, index) => value === b[index]);
}

function routeIdentity(cart, route) {
  const numericSources = route.evidence_requirements?.some(requirement => requirement?.type === NUMERIC_REQUIREMENT_TYPE)
    ? route.evidence_requirements.map(requirement => ({
      concept_id: requirement.concept_id,
        numeric_validation: cart.concepts?.[requirement.concept_id]?.numeric_validation,
        evidence_validations: cart.concepts?.[requirement.concept_id]?.evidence_validations,
    })) : undefined;
  const source = {
    question_id: cart.question_id,
    question_type: cart.question_type,
    problem_text: cart.problem_text,
    diagram: cart.diagram,
    diagram_visible: cart.diagram_visible,
    source_expression: route.source_expression,
    variables: route.variables,
    final_answer: cart.final_answer,
    numeric_sources: numericSources,
  };
  return {
    source_sha256: sha256(source),
    contract_sha256: sha256({ source, route }),
  };
}

/** Current source/contract identity for binding a delivered route explanation. */
export function solutionRouteProvenanceIdentity(cart, routeId) {
  const route = cart?.solution_routes?.find(candidate => candidate.id === routeId);
  return route ? { route_id: route.id, ...routeIdentity(cart, route) } : null;
}

function routeKind(route) {
  const types = new Set((route?.evidence_requirements || []).map(requirement => requirement?.type));
  if (types.size === 1 && types.has('expression_equivalence')) return 'algebraic';
  if (types.size === 1 && types.has(NUMERIC_REQUIREMENT_TYPE)) return 'numeric';
  return null;
}

function routeNode(requirement) {
  return { evidence_validations: [{ ...requirement }] };
}

function routeAdoptedOutsideHypothesis(message, locale) {
  const assertionText = quantityAssertionText(message);
  const pattern = locale === 'fr'
    ? /\b(?:ma|cette|la)\s+(?:m[eé]thode|fa[cç]on|voie|approche|raccourci)\b[^.!?]*(?:\b(?:est|semble)\s+(?:valide|correcte?)|\b(?:fonctionne|donne|m[eè]ne)\b[^.!?]*(?:bonne|correcte?|r[eé]ponse|r[eé]sultat))/iu
    : /\b(?:my|this|that|the)\s+(?:way|method|route|approach|shortcut)\b[^.!?]*(?:\b(?:is|was|seems?)\s+(?:valid|correct)|\b(?:works?|gets?|gives?|matches?)\b[^.!?]*(?:right|correct|answer|result))/iu;
  return pattern.test(assertionText);
}

function routeExplicitlyRejected(message, locale) {
  const assertionText = quantityAssertionText(message);
  const pattern = locale === 'fr'
    ? /\b(?:ma|cette|la)\s+(?:m[eé]thode|fa[cç]on|voie|approche|raccourci)\b[^.!?]{0,80}(?:n['’]\s*est\s+pas\s+(?:valide|correcte?)|ne\s+fonctionne\s+pas|est\s+(?:fausse|incorrecte|invalide))/iu
    : /\b(?:my|this|that|the)\s+(?:way|method|route|approach|shortcut)\b[^.!?]{0,80}(?:is(?:n['’]t|\s+not)\s+(?:valid|correct)|does(?:n['’]t|\s+not)\s+work|is\s+(?:wrong|incorrect|invalid))/iu;
  return pattern.test(assertionText);
}

function requirementEvidence(requirement, message, history, locale, { adoptedConclusion = false, conclusionCart = null } = {}) {
  if (routeExplicitlyRejected(message, locale)) return null;
  const node = routeNode(requirement);
  // A terminal solution claim supersedes earlier expanded working. Do not
  // accept a correct uncollected line when the learner's later final line is
  // wrong. The existing parser/form/equivalence contracts own this decision.
  if (adoptedConclusion && requirement.required_form === 'expanded') {
    const terminal = algebraicEvidenceClaims(quantityAssertionText(message, { includeConditional: true }), requirement, { learnerCandidate: true })
      .filter(claim => expressionHasRequiredFormClaim(claim.text, requirement)).at(-1);
    if (!terminal || !conceptHasEvidence(node, terminal.text, locale)) return null;
  }
  // Force the learner-candidate provenance pass even in a synthetic/new
  // session with no prior tutor turn, so quoted material never becomes proof.
  const provenanceHistory = (Array.isArray(history) && history.some(entry => entry?.role === 'assistant'))
    ? history : [{ role: 'assistant', content: '' }];
  const ownedAssertion = quantityAssertionText(message);
  const independent = independentEvidenceText(node, ownedAssertion, provenanceHistory, locale, { learnerCandidate: true });
  if (conceptHasEvidence(node, independent, locale)) return independent;
  // A complete route may be introduced under conversational "if I use ..."
  // wording and then explicitly adopted in the same turn. Admit that narrow
  // current-conclusion case only when the whole source-equivalent assertion is
  // valid and no tutor turn supplied an equivalent witness. Historical
  // hypothetical work and copied mathematics remain ineligible.
  const independentlyAdopted = routeAdoptedOutsideHypothesis(message, locale)
    || (conclusionCart && adoptedFinalChoice(conclusionCart, quantityAssertionText(message), locale));
  if (!adoptedConclusion || !independentlyAdopted
    || !conceptHasEvidence(node, quantityAssertionText(message, { includeConditional: true }), locale)
    || provenanceHistory.some(entry => entry?.role === 'assistant' && entry.content
      && conceptHasEvidence(node, String(entry.content || ''), locale))) return null;
  return String(message || '');
}

/** One owner for the adopted, complete expanded result across live and saved proof. */
function completeResultWitness(cart, route, requirement, message, history, locale) {
  const assessed = assessSolutionRouteTurn(cart, message, history, locale);
  const owners = assessed.claims.filter(claim => claim.declaration_id === route.id
    && claim.role === 'adopted' && claim.ownership === 'whole_result'
    && claim.result_scope === 'complete_solution'
    && ['independent', 'tutor_supplied'].includes(claim.provenance));
  if (!owners.length) return null;
  const latestOwner = owners.at(-1);
  const verdict=latestOwner.math_verdict;
  if(!verdict||verdict.status!=='supported')return {status:'unknown',witness:null,claim:latestOwner};
  const origin = latestOwner.provenance === 'tutor_supplied' ? 'assisted' : 'independent';
  if(verdict.relation==='different')return {status:'contradicted',witness:null,claim:latestOwner};
  if(verdict.relation!=='equivalent')return {status:'unknown',witness:null,claim:latestOwner};
  if (latestOwner.assessment === 'contradicted') return { status: 'contradicted', witness: null, claim: latestOwner };
  if (latestOwner.assessment !== 'validated') {
    return { status: 'unknown', witness: null, claim: latestOwner };
  }
  if (!verdict.required_form) {
    return { status: 'unknown', witness: null };
  }
  return { status: 'validated', witness: {
    text: latestOwner.raw_span,
    claim_id: latestOwner.id,
    result_origin: origin,
    math_verdict: verdict,
    source_id: latestOwner.source_id,
    source_sha256: latestOwner.source_sha256,
  }, claim: latestOwner };
}

function numericRequirementStatus(cart, requirement, message, history, locale) {
  const node = cart?.concepts?.[requirement.concept_id];
  if (!node?.numeric_validation) return { status: 'missing', evidence: null };
  const rawStatus = numericResultAssertionStatus(message, node, locale);
  const rawStructural = matchesStructuralNumericEvidence(node, message);
  if (rawStatus !== 'verified' && !rawStructural) return { status: rawStatus, evidence: null };
  const provenanceHistory = (Array.isArray(history) && history.some(entry => entry?.role === 'assistant'))
    ? history : [{ role: 'assistant', content: '' }];
  const independent = independentEvidenceText(node, message, provenanceHistory, locale, { learnerCandidate: true });
  const independentStatus = numericResultAssertionStatus(independent, node, locale);
  const independentStructural = matchesStructuralNumericEvidence(node, independent);
  return independentStatus === 'verified' || independentStructural
    ? { status: 'verified', evidence: independent }
    : { status: 'unverified', evidence: null };
}

function numericHistoryHasContradiction(cart, history, locale) {
  return (Array.isArray(history) ? history : []).some(entry => entry?.role === 'user'
    && numericRouteHasContradiction(cart, entry.content, locale));
}

function numericRouteHasContradiction(cart, message, locale) {
  // A complete result cannot certify a worked solution that still adopts a
  // false upstream quantity. Check the same authored numeric contracts used by
  // concept evidence; earlier mistakes corrected in a later turn remain history.
  return Object.values(cart?.concepts || {}).some(node => node?.numeric_validation
    && numericResultAssertionStatus(String(message || ''), node, locale) === 'contradicted');
}

function assistantProofContext(history) {
  return (Array.isArray(history) ? history : [])
    .filter(entry => entry?.role === 'assistant')
    .map(entry => String(entry.content || ''));
}

function proofHistory(messages) {
  return (Array.isArray(messages) ? messages : []).map(content => ({ role: 'assistant', content }));
}

function historyDigest(history) {
  return sha256((Array.isArray(history) ? history : []).map(entry => ({
    role: entry?.role || null,
    content: String(entry?.content || ''),
    ...(entry?.completed_calculation ? { completed_calculation: entry.completed_calculation } : {}),
  })));
}

function receiptDigest(receipt) {
  const { receipt_sha256: ignored, ...unsigned } = receipt || {};
  void ignored;
  return sha256(unsigned);
}

function snapshotDigest(snapshot) {
  const { outcome_sha256: ignored, ...unsigned } = snapshot || {};
  void ignored;
  return sha256(unsigned);
}

function hasConclusionSupport(cart) {
  const answer = cart?.final_answer;
  if (typeof answer === 'string' || typeof answer === 'number') return String(answer).trim() !== '';
  return Boolean(answer && typeof answer === 'object'
    && Object.values(answer).some(value => typeof value === 'string' && value.trim()));
}

function teachingRequirementStatus(requirement, record, locale) {
  const node = routeNode(requirement);
  const assertionProjection = quantityAssertionText(record.message, { includeConditional: true });
  const candidateClaims = algebraicEvidenceClaims(assertionProjection, requirement, { learnerCandidate: true })
    .map(claim => claim.text).filter(Boolean).join('; ');
  if (!candidateClaims || !expressionHasRequiredFormClaim(candidateClaims, requirement)) return 'missing';
  if (!conceptHasEvidence(node, candidateClaims, locale)) {
    // The route-selecting outer-square form has a unique owner. An arbitrary
    // expanded polynomial may instead be a canonical sub-result, so it is
    // merely missing route proof unless it validates the declared final form.
    return requirement.required_form === 'expanded_square' ? 'contradicted' : 'missing';
  }
  const independent = independentEvidenceText(node, candidateClaims, record.prior, locale, { learnerCandidate: true });
  return conceptHasEvidence(node, independent, locale) ? 'verified' : 'unverified';
}

function routeProductPrefixTarget(route) {
  // For a route whose source is U²V², the learner may first establish UV
  // before deciding whether to continue by squaring it. Keep this derived from
  // the authored route source rather than a question-specific expected value.
  const match = String(route?.source_expression || '').match(/^\((.+)\)\^2\*\((.+)\)\^2$/u);
  return match ? `(${match[1]})*(${match[2]})` : null;
}

function routeProductPrefixWitness(route, record, locale) {
  const target = routeProductPrefixTarget(route);
  if (!target) return null;
  const specification = {
    type: 'expression_equivalence',
    expected: target,
    variables: route.variables,
    required_form: 'expanded',
  };
  const projection = quantityAssertionText(record.message);
  const claims = algebraicEvidenceClaims(projection, specification, { learnerCandidate: true })
    .map(claim => claim.text).filter(Boolean);
  const matching = claims.find(claim => expressionHasRequiredFormClaim(claim, specification)
    && expressionEquivalentEvidence(claim, specification));
  if (!matching) return null;
  const prior = record.prior.some(entry => entry?.role === 'assistant')
    ? record.prior : [{ role: 'assistant', content: '' }];
  const independent = independentEvidenceText(routeNode(specification), matching, prior, locale, { learnerCandidate: true });
  return expressionEquivalentEvidence(independent, specification)
    ? { history_index: record.history_index, current: record.current, expression: matching }
    : null;
}

function hasContradictoryCurrentProductPrefix(route, message) {
  const target = routeProductPrefixTarget(route);
  if (!target) return false;
  const specification = {
    type: 'expression_equivalence',
    expected: target,
    variables: route.variables,
    required_form: 'expanded',
  };
  const claims = algebraicEvidenceClaims(quantityAssertionText(message), specification, { learnerCandidate: true });
  return claims.some(claim => expressionHasRequiredFormClaim(claim.text, specification)
    && !expressionEquivalentEvidence(claim.text, specification));
}

function asksToSquareRouteProduct(message, locale) {
  const text = String(message || '');
  return locale === 'fr'
    ? /\b(?:carr[eé]|mettre au carr[eé]|[eé]lever au carr[eé])\b/iu.test(text)
      && /\b(?:produit|trin[oô]me|expression|le tout|ensemble)\b/iu.test(text)
    : /\b(?:square|squaring)\b/iu.test(text)
      && /\b(?:product|trinomial|whole|entire|that|it)\b/iu.test(text);
}

function adoptedFinalChoice(cart, message, locale) {
  const letter = finalAnswerLetter(cart, locale);
  if (!letter || !studentMatchesFinalAnswer(cart, message, locale)) return false;
  const escaped = letter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const explicit = new RegExp(
    `(?:\\b(?:option|choice|answer|réponse|reponse|choix)\\b(?:\\s+(?:is|est))?\\s*[:=-]?\\s*${escaped}\\b|\\b(?:choose|chose|select|pick|choisis|choisir|sélectionne|selectionne)\\s+(?:option\\s+)?${escaped}\\b|^\\s*${escaped}\\s*[.!]?\\s*$)`,
    'iu',
  );
  return explicit.test(String(message || ''));
}

function validExplicitChoice(cart, entry, choiceId = entry?.selected_choice?.id) {
  if (!cart?.problem_contract || typeof choiceId !== 'string') return false;
  const choices = cart.problem_contract.mathematical_problem?.choices || [];
  const record = entry?.selected_choice;
  return Boolean(choices.some(item => item?.id === choiceId) && record && record.id === choiceId
    && Number.isInteger(record.turn) && record.turn === entry.turn
    && typeof record.request_id === 'string' && record.request_id
    && record.message_sha256 === sha256(String(entry.content || ''))
    && record.choices_sha256 === sha256(JSON.stringify(choices)));
}

/** Validate optional solution-route declarations without mutating the cartridge. */
export function solutionCompletionContractError(cart) {
  if (cart?.solution_routes === undefined) return solutionPathBindingsContractError(cart);
  if (!Array.isArray(cart.solution_routes) || !cart.solution_routes.length) {
    return 'solution_routes must be a non-empty array when present';
  }
  if (!cart.question_id || !hasConclusionSupport(cart)) {
    return 'solution_routes require question_id and final_answer conclusion support';
  }
  const ids = new Set();
  for (let routeIndex = 0; routeIndex < cart.solution_routes.length; routeIndex += 1) {
    const route = cart.solution_routes[routeIndex];
    const at = `solution_routes[${routeIndex}]`;
    if (!route || typeof route !== 'object' || Array.isArray(route)) return `${at} must be an object`;
    if (typeof route.id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(route.id)) return `${at}.id must be snake_case`;
    if (ids.has(route.id)) return `${at}.id must be unique`;
    ids.add(route.id);
    if (!localizedPair(route.label)) return `${at}.label must contain non-empty en/fr strings`;
    if (!localizedPair(route.completion_explanation)) {
      return `${at}.completion_explanation must contain non-empty en/fr strings`;
    }
    if (route.teaching_explanation !== undefined && !localizedPair(route.teaching_explanation)) {
      return `${at}.teaching_explanation must contain non-empty en/fr strings`;
    }
    if (route.teaching_followups !== undefined && (!Array.isArray(route.teaching_followups)
      || !route.teaching_followups.length || route.teaching_followups.some(item => !localizedPair(item)
        || (item.intent !== undefined && !SUPPORTED_ROUTE_FOLLOWUP_INTENTS.has(item.intent))))) {
      return `${at}.teaching_followups must be localized pairs with supported optional intent metadata`;
    }
    const expandedResultAndChoice = route.proof_contract === 'expanded_result_and_choice';
    if (route.proof_contract !== undefined && !expandedResultAndChoice) {
      return `${at}.proof_contract is unsupported`;
    }
    if (!Array.isArray(route.evidence_requirements)
      || (expandedResultAndChoice ? route.evidence_requirements.length !== 1 : route.evidence_requirements.length < 2)) {
      return `${at}.evidence_requirements must contain intermediate and final proof`;
    }
    const kind = routeKind(route);
    if (!kind) return `${at}.evidence_requirements must use one supported proof type`;
    if (expandedResultAndChoice && kind !== 'algebraic') {
      return `${at}.proof_contract requires expression_equivalence evidence`;
    }
    if (kind === 'numeric') {
      const conceptIds = new Set();
      let currentRequirements = 0;
      for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
        const requirement = route.evidence_requirements[requirementIndex];
        const reqAt = `${at}.evidence_requirements[${requirementIndex}]`;
        if (typeof requirement.concept_id !== 'string' || !Object.hasOwn(cart.concepts || {}, requirement.concept_id)) {
          return `${reqAt}.concept_id must reference an existing concept`;
        }
        if (conceptIds.has(requirement.concept_id)) return `${reqAt}.concept_id must be unique within the route`;
        conceptIds.add(requirement.concept_id);
        if (requirement.required_form !== 'numeric_result') return `${reqAt}.required_form must be numeric_result`;
        const validation = cart.concepts[requirement.concept_id]?.numeric_validation;
        if (!validation || !Number.isFinite(Number(validation.expected))
          || !Number.isFinite(Number(validation.tolerance))
          || Number(validation.tolerance) < 0) {
          return `${reqAt}.concept_id must own a complete numeric_validation`;
        }
        if (requirement.required_current === true) currentRequirements += 1;
        else if (requirement.required_current !== undefined) return `${reqAt}.required_current must be true when present`;
      }
      const finalRequirement = route.evidence_requirements.at(-1);
      if (currentRequirements !== 1 || finalRequirement.required_current !== true) {
        return `${at} must require exactly its final numeric result on the current turn`;
      }
      if (finalRequirement.concept_id !== cart.concept_order?.at(-1)) {
        return `${at} final numeric result must reference the final concept`;
      }
      const finalValidation = cart.concepts[finalRequirement.concept_id].numeric_validation;
      if (!numericValueMatch(String(cart.final_answer || ''), finalValidation.expected, finalValidation.tolerance)) {
        return `${at} final numeric result must match final_answer support`;
      }
      continue;
    }
    if (!finalAnswerLetter(cart)) return `${at} requires multiple-choice final_answer conclusion support`;
    if (typeof route.source_expression !== 'string' || !route.source_expression.trim()) {
      return `${at}.source_expression must be non-empty`;
    }
    if (!Array.isArray(route.variables) || !route.variables.length
      || route.variables.some(variable => typeof variable !== 'string' || !/^[a-z][a-z0-9_]*$/i.test(variable))) {
      return `${at}.variables must contain valid identifiers`;
    }
    const forms = new Set();
    for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
      const requirement = route.evidence_requirements[requirementIndex];
      const reqAt = `${at}.evidence_requirements[${requirementIndex}]`;
      if (!requirement || requirement.type !== 'expression_equivalence'
        || typeof requirement.expected !== 'string' || !requirement.expected.trim()) {
        return `${reqAt} must be an expression_equivalence with a non-empty expected expression`;
      }
      if (!SUPPORTED_FORMS.has(requirement.required_form)) return `${reqAt}.required_form is unsupported`;
      if (requirement.teaching_prompt !== undefined && !localizedPair(requirement.teaching_prompt)) {
        return `${reqAt}.teaching_prompt must contain non-empty en/fr strings`;
      }
      if (!sameVariables(requirement.variables, route.variables)) return `${reqAt}.variables must match the route`;
      forms.add(requirement.required_form);
      if (!expressionEquivalentEvidence(route.source_expression, {
        type: 'expression_equivalence', expected: requirement.expected, variables: route.variables,
      })) return `${reqAt}.expected is not equivalent to source_expression`;
    }
    if (expandedResultAndChoice && (forms.size !== 1 || !forms.has('expanded'))) {
      return `${at} must require exactly one expanded result plus the adopted choice`;
    }
    if (!expandedResultAndChoice && (!forms.has('expanded_square') || !forms.has('expanded'))) {
      return `${at} must require expanded_square intermediate proof and expanded final proof`;
    }
  }
  return solutionPathBindingsContractError(cart);
}

/** Bind authored solution-path entries to graph concepts without translating the contract keys. */
export function solutionPathBindingsContractError(cart) {
  if (cart?.solution_path_bindings === undefined) return null;
  const bindings = cart.solution_path_bindings;
  if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) {
    return 'solution_path_bindings must be an object keyed by concept id';
  }
  if (!Array.isArray(cart.solution_path)) return 'solution_path_bindings require a solution_path array';
  const used = new Set();
  for (const [conceptId, indices] of Object.entries(bindings)) {
    if (!Object.hasOwn(cart.concepts || {}, conceptId)) return `solution_path_bindings.${conceptId} must reference an existing concept`;
    if (!Array.isArray(indices) || !indices.length) return `solution_path_bindings.${conceptId} must be a non-empty index array`;
    for (const index of indices) {
      if (!Number.isInteger(index) || index < 0 || index >= cart.solution_path.length) {
        return `solution_path_bindings.${conceptId} contains an out-of-range solution_path index`;
      }
      if (used.has(index)) return `solution_path index ${index} must be bound to at most one concept`;
      used.add(index);
      if (!localizedPair(cart.solution_path[index])) return `solution_path[${index}] must contain non-empty en/fr strings`;
    }
  }
  return null;
}

/** Shared source entries for the authored catalog and Tutor brief. */
export function boundSolutionPathEntries(cart, conceptId, locale = DEFAULT_LOCALE) {
  const indices = cart?.solution_path_bindings?.[conceptId];
  if (!Array.isArray(indices) || solutionPathBindingsContractError(cart)) return [];
  const sourceIds = indices.map(index => `solution_path.${index}`);
  const sourceId = sourceIds.length === 1 ? sourceIds[0] : `solution_path_bindings.${conceptId}`;
  const text = indices.map(index => pick(cart.solution_path[index], locale).value || '').filter(Boolean).join('\n');
  return text ? [{
    id: sourceId,
    source_id: sourceId,
    source_ids: sourceIds,
    concept_id: conceptId,
    path_indices: indices.slice(),
    text,
  }] : [];
}

/** Describe a source-validated alternate route for teaching only. This query
 * never writes session state, issues a completion receipt, or changes mastery. */
export function assessSolutionRouteTurn(cart, message, history = [], locale = DEFAULT_LOCALE, turn = null) {
  const declarations = (cart?.solution_routes || []).filter(route => routeKind(route) === 'algebraic')
    .map(route => ({
      id: route.id, route_id: route.id, source_id: `solution_routes.${route.id}.source_expression`,
      source_expression: route.source_expression, variables: route.variables,
      result_scope: route.proof_contract === 'expanded_result_and_choice' ? 'complete_solution' : null,
      relationships: route.proof_contract === 'expanded_result_and_choice' ? cart.math_relationships || [] : [],
      requirements: route.evidence_requirements.map((requirement, index) => ({
        ...requirement, id: `${route.id}:requirement:${index}`,
        source_id: `solution_routes.${route.id}.evidence_requirements.${index}`,
      })),
    }));
  return assessLearnerMathTurn({ message, history, locale, turn, declarations });
}

export function solutionRouteTeachingContext(cart, session, message, locale = DEFAULT_LOCALE, mathAssessment = null) {
  if (!cart?.solution_routes || solutionCompletionContractError(cart)) return null;
  const history = Array.isArray(session?.history) ? session.history : [];
  const explicitContract = Boolean(cart?.problem_contract);
  const records = history.map((entry, historyIndex) => ({ entry, historyIndex }))
    .filter(record => record.entry?.role === 'user')
    .flatMap(record => {
      const submission = explicitContract ? explicitCompletedCalculation(record.entry) : null;
      const value = explicitContract ? submission?.value : String(record.entry.content || '');
      return value ? [{ history_index: record.historyIndex, message: value,
        prior: history.slice(0, record.historyIndex), current: false }] : [];
    });
  if (String(message || '').trim()) records.push({
    history_index: history.length, message: String(message || ''), prior: history, current: true,
  });
  const assessment = mathAssessment || assessSolutionRouteTurn(cart, message, explicitContract
    ? history.map(entry => entry?.role === 'user'
      ? { ...entry, content: explicitCompletedCalculation(entry)?.value || '' } : entry)
    : history, locale,
    Math.floor(history.length / 2) + 1);

  const candidates = cart.solution_routes.filter(route => routeKind(route) === 'algebraic').map((route, routeIndex) => {
    const requirements = route.evidence_requirements.map((requirement, requirementIndex) => {
      let status = 'missing';
      let witness = null;
      for (const record of [...records].reverse()) {
        const claimStatus = teachingRequirementStatus(requirement, record, locale);
        if (claimStatus === 'missing') continue;
        if (claimStatus === 'verified') {
          status = 'verified';
          const expression = algebraicEvidenceClaims(quantityAssertionText(record.message, { includeConditional: true }), requirement, { learnerCandidate: true })
            .map(claim => claim.text)
            .find(claim => expressionHasRequiredFormClaim(claim, requirement) && conceptHasEvidence(routeNode(requirement), claim, locale));
          witness = { history_index: record.history_index, current: record.current, expression: expression || null };
          break;
        }
        if (claimStatus === 'contradicted') {
          status = 'contradicted';
          break;
        }
        // A copied claim is not evidence and does not erase older independent
        // work; keep searching chronologically for its genuine source.
      }
      return {
        requirement_index: requirementIndex,
        required_form: requirement.required_form,
        status,
        ...(witness ? { witness } : {}),
      };
    });
    const prefixWitness = records.slice().reverse()
      .map(record => routeProductPrefixWitness(route, record, locale)).find(Boolean) || null;
    const finalRequirementIndex = route.evidence_requirements.findIndex(item => item.required_form === 'expanded');
    const expressionMismatchClaim = assessment.claims.find(claim => claim.assessment === 'contradicted'
      && (claim.declaration_id === route.id || route.proof_contract === 'expanded_result_and_choice')
      && ['whole_result','relationship'].includes(claim.ownership)
      && claim.provenance === 'independent');
    if (expressionMismatchClaim && requirements[finalRequirementIndex]) {
      requirements[finalRequirementIndex].status = 'contradicted';
    }
    const expressionMismatch = expressionMismatchClaim ? {
      ...expressionMismatchClaim, route_id: route.id,
      requirement_index: finalRequirementIndex,
      route_label: pick(route.label, locale).value || route.id,
    } : null;
    return { route, routeIndex, requirements, prefixWitness, expressionMismatch };
  }).filter(candidate => candidate.route.proof_contract === 'expanded_result_and_choice'
    ? (candidate.requirements.some(requirement => requirement.required_form === 'expanded'
      && requirement.status === 'verified') || candidate.expressionMismatch)
    : candidate.requirements.some(requirement => (
      requirement.required_form === 'expanded_square' && requirement.status === 'verified'
    )) || candidate.expressionMismatch || (candidate.prefixWitness
    && !candidate.requirements.some(requirement => requirement.status === 'contradicted')
    && !hasContradictoryCurrentProductPrefix(candidate.route, message)
    && asksToSquareRouteProduct(message, locale)))
    .sort((left, right) => (
    Number(Boolean(right.expressionMismatch)) - Number(Boolean(left.expressionMismatch))
      || right.requirements.filter(item => item.status === 'verified').length
      - left.requirements.filter(item => item.status === 'verified').length
      || left.routeIndex - right.routeIndex
  ));

  const selected = candidates[0];
  if (!selected) return null;
  const next = selected.requirements.find(requirement => requirement.status !== 'verified') || null;
  const teachingFromPrefix = Boolean(selected.route.proof_contract !== 'expanded_result_and_choice' && selected.prefixWitness
    && !selected.requirements.some(requirement => requirement.required_form === 'expanded_square' && requirement.status === 'verified')
    && asksToSquareRouteProduct(message, locale));
  const prefixPrompt = locale === 'fr'
    ? 'Comme les deux facteurs sont au carré, U²V² = (UV)². Peux-tu maintenant élever tout le trinôme au carré?'
    : 'Because both factors are squared, U²V² = (UV)². Can you now square the whole trinomial?';
  return {
    route_id: selected.route.id,
    label: pick(selected.route.label, locale).value || pick(selected.route.label, 'en').value,
    requirements: selected.requirements,
    next_required_form: teachingFromPrefix ? 'expanded_square' : next?.required_form || null,
    source_expression: selected.route.source_expression,
    ...(selected.expressionMismatch ? { expression_mismatch: selected.expressionMismatch } : {}),
    teaching_explanation: pick(selected.route.teaching_explanation, locale).value || '',
    teaching_prompt: teachingFromPrefix
      ? prefixPrompt
      : next ? pick(selected.route.evidence_requirements[next.requirement_index].teaching_prompt, locale).value || '' : '',
    ...(teachingFromPrefix ? { route_selection_witness: selected.prefixWitness } : {}),
  };
}

/**
 * A student may need the authored explanation of a method before they have
 * proved that method. Teaching access is not mastery credit: this returns only
 * source-authored route context and never inspects or mutates session evidence.
 */
export function learnerRequestsRouteComparison(message, locale = DEFAULT_LOCALE) {
  const text = String(message || '');
  // Asking why the squares are expanded first questions the necessity of that
  // order. It is a route choice even when the learner has not named the other
  // route yet. Keep the operation, object, and order cue in one question so a
  // definition of a square or an ordinary calculation stays with its owner.
  if (/[?？]/u.test(text) && text.split(/[?？]/u).some(question => locale === 'fr'
    ? /\bpourquoi\b/iu.test(question)
      && /\bdévelopp(?:e|er|ons|ez|ent|ement)?\b/iu.test(question)
      && /carr[ée]s?|²/iu.test(question)
      && /\b(?:d['’]abord|en\s+premier|séparément)\b/iu.test(question)
    : /\bwhy\b/iu.test(question)
      && /\bexpand(?:s|ed|ing)?\b/iu.test(question)
      && /\bsquares?\b|²/iu.test(question)
      && /\b(?:first|separately)\b/iu.test(question))) return true;
  // Natural students often ask whether a method is needed, then name its
  // alternative in a second question ("Do we need cosine law? Is dropping a
  // perpendicular messier?"). Treat that as one comparison request even when
  // the student does not say "compare" or "better". Requiring two distinct
  // method families and an actual question/choice cue avoids diverting ordinary
  // definition questions into route coaching.
  const methodFamilies = locale === 'fr' ? [
    /\b(?:loi|règle)\s+des\s+cosinus\b/iu,
    /\b(?:loi|règle)\s+des\s+sinus\b/iu,
    /\b(?:coordonn[ée]es?|repère\s+cartésien)\b/iu,
    /\b(?:perpendiculaire|hauteur|triangle\s+rectangle|pythagore)\b/iu,
    /\b(?:formule|théorème|identité|démarche|méthode)\b/iu,
  ] : [
    /\b(?:law\s+of\s+cosines|cosine\s+(?:law|rule))\b/iu,
    /\b(?:law\s+of\s+sines|sine\s+(?:law|rule))\b/iu,
    /\b(?:coordinates?|coordinate\s+(?:method|route|approach|system|setup))\b/iu,
    /\b(?:perpendicular|altitude|right\s+triangles?|pythagorean(?:\s+theorem)?)\b/iu,
  ];
  const distinctMethods = methodFamilies.filter(pattern => pattern.test(text)).length;
  const methodChoiceCue = locale === 'fr'
    ? /\b(?:pourquoi|faut[- ]il|nécessaire|plutôt|au lieu de|autre|différent|plus|moins|meilleur|difficile|compliqué|rapide|efficace)\b/iu
    : /\b(?:why|need|necessary|instead|rather\s+than|alternative|different|more|less|better|messier|harder|simpler|faster|slower|efficient|speed|reason)\b/iu;
  if (distinctMethods >= 2 && methodChoiceCue.test(text) && /[?？]/u.test(text)) return true;
  // A student may compare a named mathematical method with the tutor's staged
  // teaching route without naming the second method ("why step by step if we
  // can go straight to the cosine rule?"). Treat the process itself as the
  // second route only when a concrete method, an explicit process contrast,
  // and a question/choice cue are all present.
  const stagedRoute = locale === 'fr'
    ? /\b(?:pas\s+à\s+pas|étape\s+par\s+étape|démarche\s+plus\s+longue|méthode\s+directe|aller\s+directement)\b/iu
    : /\b(?:step[- ]by[- ]step|stepwise|longer\s+(?:way|route|method|process)|direct\s+(?:shot|route|method|approach)|go\s+straight\s+to|do\s+it\s+directly)\b/iu;
  if (distinctMethods >= 1 && stagedRoute.test(text) && methodChoiceCue.test(text) && /[?？]/u.test(text)) return true;
  const firstStepVsDirect = locale === 'fr'
    ? /\b(?:commencer|débuter|identifier|nommer|étape|d'abord)\b[\s\S]{0,100}\b(?:directement|tout\s+de\s+suite|simplement|sans\s+passer\s+par)\b/iu
    : /\b(?:start(?:ing)?|begin(?:ning)?|identify|label|first\s+step|step\s+first)\b[\s\S]{0,100}\b(?:go\s+straight|directly|just\s+use|skip\s+that\s+step)\b/iu;
  if (distinctMethods >= 1 && firstStepVsDirect.test(text) && methodChoiceCue.test(text) && /[?？]/u.test(text)) return true;
  // The learner often names one method in their working sentence, then asks
  // "where does that order save a step?" in the next sentence. Keep the
  // method and the explicit route-comparison request together without making
  // a generic calculation/height question into a method comparison.
  if (locale === 'en'
    && /\b(?:cosine(?:\s+(?:rule|law))?|sine(?:\s+(?:rule|law))?|coordinate\s+(?:method|route|approach)|right\s+triangle|pythagorean\s+theorem)\b/iu.test(text)
    && /(?:\?|\b(?:show|tell|explain)\s+me\b)/iu.test(text)
    && /\b(?:route|method|approach|order|sequence|start(?:ing)?|begin(?:ning)?|first)\b[\s\S]{0,160}\b(?:faster|slower|extra\s+steps?|save\s+(?:a\s+)?step|cost\s+extra|better|more\s+direct)|\b(?:faster|slower|extra\s+steps?|save\s+(?:a\s+)?step|cost\s+extra|better|more\s+direct)\b[\s\S]{0,160}\b(?:route|method|approach|order|sequence|start(?:ing)?|begin(?:ning)?|first)\b/iu.test(text)) return true;
  // In a worked turn the method name may precede a short comparative question
  // ("is going through that value less reliable?"). The question still has to
  // ask about relative merit; an ordinary numeric or height check is not one.
  if (locale === 'en' && /[?？]/u.test(text)
    && /\b(?:law[- ]of[- ](?:cosines|sines)|cosine[- ]law|sine[- ]law|coordinate\s+(?:method|route|approach|setup|system)|quadratic\s+(?:method|route|approach))\b/iu.test(text)
    && text.split(/(?<=[?？.!;])\s+/u).some(part => /[?？]/u.test(part)
      && /\b(?:less|more)\s+reliable|\b(?:worse|better|prefer|privilege|faster|slower|cleaner|simpler|advantage|numerical\s+stability|fewer\s+steps|just\s+preference)\b/iu.test(part))) return true;
  // Keep method words and comparison/necessity cues in the same question or
  // explicit request. R24 exposed that generic "step" plus "need to" can
  // misclassify coordinate questions; R25 showed that declarative requests
  // such as "I'd like to know which sequence is cleaner" were dropped because
  // this classifier only retained fragments ending in a question mark.
  const parts = text.split(/(?<=[?？.!;])\s+/u);
  const requestFrame = locale === 'fr'
    ? /\b(?:j['’]aimerais|je\s+voudrais|je\s+veux|montre[- ]moi|explique[- ]moi|pas\s+convaincu)\b/iu
    : /\b(?:i['’]d\s+like|i\s+would\s+like|i\s+want|show\s+me|tell\s+me|help\s+me\s+understand|not\s+convinced)\b/iu;
  const questions = parts.map((question, index) => {
    if (!/[?？]/u.test(question) && !requestFrame.test(question)) return question;
    if (index === 0) return question;
    // A learner may state the comparison immediately before asking a short
    // follow-up ("the 'better' claim ...?"). Carry that context only when it
    // explicitly names and compares a method and the question refers back to it.
    const refersBack = /\b(?:that|it|this\s+(?:method|route|approach|order|sequence)|the\s+["“]?better["”]?\s+(?:claim|method|route)|the\s+(?:actual|main|real)\s+(?:advantage|difference|reason))\b/iu.test(question);
    const priorComparison = parts.slice(Math.max(0, index - 3), index).reverse().find(previous =>
      /\b(?:method|way|route|approach|sequenc(?:e|ing)|order|law\s+of\s+(?:sines|cosines)|sine\s+rule|cosine\s+rule|coordinate\s+(?:method|approach|route|setup|system|geometry)|pythagorean(?:\s+theorem)?)\b/iu.test(previous)
      && /\b(?:better|safer|different|instead|advantage|compare|prefer|preference|more|less|valid|risk|short(?:er|est)|clean(?:er|est)|simpler|easier|efficient|interchangeable)\b/iu.test(previous));
    return refersBack && priorComparison ? `${priorComparison} ${question}` : question;
  }).filter(part => /[?？]/u.test(part) || requestFrame.test(part));
  return questions.some(question => {
    const explicitTechnique = locale === 'fr'
      ? /\b(?:méthode|façon|voie|approche|raccourci|technique|loi\s+des\s+(?:sinus|cosinus)|règle\s+des\s+(?:sinus|cosinus)|méthode\s+de\s+coordonnées|repère\s+cartésien|quadratique\s+en\s+coordonnées|pythagore)\b/iu.test(question)
      : /\b(?:method|way|route|approach|shortcut|technique|strategy|sequenc(?:e|ing)|order|law\s+of\s+(?:sines|cosines)|sine[- ]law|cosine[- ]law|sine\s+rule|cosine\s+rule|coordinate\s+(?:method|approach|route|setup|system|geometry|quadratic)|pythagorean(?:\s+theorem)?)\b/iu.test(question);
    const broaderTechnique = locale === 'fr'
      ? /\b(?:formule|développement|relation|équation|résoudre|calculer|calcul|démarche|configuration)\b/iu.test(question)
      : /\b(?:formula|expansion|bookkeeping|relation|equation|solve|calculate|calculation|setup)\b/iu.test(question);
    if (!explicitTechnique && !broaderTechnique) return false;
    const asks = locale === 'fr'
      ? /[?？]|\b(?:pourquoi|comment|est-ce|j['’]aimerais|je\s+(?:veux|voudrais)|montre[- ]moi|pas\s+convaincu)\b/iu.test(question)
      : /[?？]|\b(?:why|how|what|is|can|could|should|would|i['’]d\s+like|i\s+would\s+like|i\s+want|show\s+me|not\s+convinced)\b/iu.test(question);
    const compares = locale === 'fr'
      ? /\b(?:plutôt|autre|différent|équivalent|même|meilleur|plus|moins|avantage|risque|valide|compar|sûr|erreur|faute|piège|détect|repér|attrap|vérification|contrôle|simple|facile|difficile|propre|efficace|vaut|préférer)\b/iu.test(question)
      : /\b(?:instead|other|alternative|different|equivalent|same|better|safer|more|less|short(?:er|est)|advantage|drawback|risk|valid|compare|fewer|smarter|error|mistake|misstep|slip|trap|catch(?:es|ing)?|detect|spot|miss|prevent|check(?:point|ability|ing)?|verify|sanity[- ]check|safety|clean(?:er|est)|simpler|easier|harder|efficient|worth|prefer|preference|interchangeable|(?:did|does|would)\s+not|(?:didn|doesn|wouldn)'t)\b/iu.test(question);
    const necessityOrAvoidance = locale === 'fr'
      ? /\b(?:inévitable|nécessaire|obligatoire|faut[- ]il|doit[- ]on|sans|éviter|contourner|sauter|alternative)\b/iu.test(question)
      : /\b(?:unavoidable|necessary|must|have\s+to|need\s+to|required|without|avoid|bypass|skip|alternative)\b/iu.test(question);
    // A broad work word (calculate/formula/equation) is enough only when the
    // learner explicitly compares options. Merely asking whether they need to
    // calculate something is not a request for route-comparison teaching.
    return asks && (compares && (explicitTechnique || broaderTechnique)
      || necessityOrAvoidance && explicitTechnique);
  });
}

/** Source route facts for a relevant learner question, independent of route proof. */
function routeTeachingFollowupMatchesIntent(followup, message, locale) {
  if (followup?.intent === 'method_necessity') {
    const text = String(message || '');
    const asksNecessity = locale === 'fr'
      ? /[?？]/u.test(text) && /\b(?:nécessaire|obligatoire|faut[- ]il|doit[- ]on|peut[- ]on\s+(?:sauter|éviter)|facultatif|en\s+trop)\b/iu.test(text)
      : /[?？]/u.test(text) && /\b(?:necessary|required|must\s+(?:i|we|you)|need\s+to|have\s+to|is\s+it\s+(?:needed|required)|optional|extra\s+work|do\s+i\s+have\s+to)\b/iu.test(text);
    return asksNecessity && learnerRequestsRouteComparison(text, locale);
  }
  if (followup?.intent !== 'derivation_detail') return true;
  const current = String(message || '');
  // A derivation aid is for a specific question about the learner's working,
  // not any route-comparison message that happens to mention equations.
  const namesMathObject = locale === 'fr'
    ? /\b(?:équation|calcul|dériv|étapes?|quadratique|terme|x²)\b/iu.test(current)
    : /\b(?:equation|calculation|deriv|steps?|quadratic|term)\b|\bx\s*(?:\^\s*2|²)/iu.test(current);
  const asksAboutItsWorking = locale === 'fr'
    ? /\b(?:pourquoi|comment|où|vérifie|correct|annul|terme)\b/iu.test(current)
    : /\b(?:why|how|where|check|correct|cancel|term)\b/iu.test(current);
  const presentsWorking = /(?:\b\d+\s*(?:\^\s*2|²)?\s*[=+−-]|\bx\s*(?:\^\s*2|²)?\s*[=+−-])/iu.test(current);
  const asksForMathDetail = /[?？]/u.test(current) && namesMathObject
    && (asksAboutItsWorking || presentsWorking);
  const namesConstruction = locale === 'fr'
    ? /\b(?:perpendiculaire|hauteur|construction|projection)\b/iu.test(current)
    : /\b(?:perpendicular|altitude|construction|drop(?:ped)?|foot\s+of)\b/iu.test(current);
  return asksForMathDetail && namesConstruction;
}

export function authoredSolutionRouteSupport(cart, message, locale = DEFAULT_LOCALE) {
  if (!Array.isArray(cart?.solution_routes)) return null;
  const methodNecessityRequested = cart.solution_routes.some(route =>
    (route.teaching_followups || []).some(followup => followup?.intent === 'method_necessity'
      && routeTeachingFollowupMatchesIntent(followup, message, locale)));
  const matchesFollowup = followup => (!methodNecessityRequested || followup?.intent === 'method_necessity')
    && routeTeachingFollowupMatchesIntent(followup, message, locale);
  const hasExplicitFollowupRequest = cart.solution_routes.some(route =>
    (route.teaching_followups || []).some(followup => followup?.intent && matchesFollowup(followup)));
  if (!learnerRequestsRouteComparison(message, locale) && !hasExplicitFollowupRequest) return null;
  const candidates = cart.solution_routes.filter(route => pick(route?.teaching_explanation, locale).value
    && (!hasExplicitFollowupRequest || (route.teaching_followups || []).some(followup =>
      matchesFollowup(followup))));
  if (!candidates.length) return null;
  // A comparison question needs the authored comparison, even when the
  // learner mentions one route by name more often. Choosing that single route
  // can silently lose the prerequisite or the equivalence under discussion.
  const overview = candidates.find(route => /^(?:compare|comparer)\b/iu.test(
    pick(route.label, locale).value || '',
  ));
  const text = String(message || '').toLocaleLowerCase();
  const tokens = value => String(value || '').toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [];
  const scored = candidates.map((route, index) => ({
    route,
    index,
    score: new Set(tokens(pick(route.label, locale).value)).size
      ? [...new Set(tokens(pick(route.label, locale).value))].filter(token => text.includes(token)).length
      : 0,
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  // A learner can ask a genuine comparison without using either authored
  // route's title. Only a route explicitly authored as a comparison overview
  // may answer that generic question; do not guess an arbitrary method.
  if (candidates.length > 1 && scored[0].score === 0 && !overview) return null;
  const route = overview || scored[0].route;
  return {
    route_id: route.id,
    label: pick(route.label, locale).value || pick(route.label, 'en').value,
    source_expression: route.source_expression,
    teaching_explanation: pick(route.teaching_explanation, locale).value,
    teaching_followups: (route.teaching_followups || []).filter(followup => matchesFollowup(followup))
      .map(item => pick(item, locale).value),
  };
}

/** Build a deterministic, non-mutating completion receipt for one current turn. */
export function assessSolutionCompletion(cart, session, message, locale = DEFAULT_LOCALE, options = {}) {
  if (!cart?.solution_routes) return null;
  if (solutionCompletionContractError(cart)) return null;
  const history = Array.isArray(session?.history) ? session.history : [];
  const explicitContract = Boolean(cart?.problem_contract);
  const records = history.map((entry, historyIndex) => ({ entry, historyIndex }))
    .filter(record => record.entry?.role === 'user')
    .flatMap(record => {
      const submission = explicitContract ? explicitCompletedCalculation(record.entry) : null;
      const value = explicitContract ? submission?.value : String(record.entry.content || '');
      if (!value) return [];
      return [{ history_index: record.historyIndex, message: value,
        dialogue: String(record.entry.content || ''), prior: history.slice(0, record.historyIndex),
        ...(submission ? { submission } : {}) }];
    });
  const currentCalculation = explicitContract ? options.completedCalculation : message;
  if (typeof currentCalculation === 'string' && currentCalculation.trim()) records.push({
    history_index: history.length, message: currentCalculation, dialogue: String(message || ''),
    prior: history, adopted_conclusion: true,
    ...(explicitContract && options.selectedChoiceId ? { selected_choice_id: options.selectedChoiceId } : {}),
    ...(explicitContract ? { currentCalculation,
      submission: { calculation_sha256: sha256(currentCalculation) } } : {}),
  });

  for (const route of cart.solution_routes) {
    const kind = routeKind(route);
    if (kind === 'algebraic' && (explicitContract
      ? options.selectedChoiceId !== cart.problem_contract.mathematical_problem?.matching_choice_id
      : !adoptedFinalChoice(cart, message, locale))) continue;
    if (kind === 'numeric' && numericRouteHasContradiction(cart, message, locale)) continue;
    const witnesses = [];
    let complete = true;
    for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
      const requirement = route.evidence_requirements[requirementIndex];
      const eligible = kind === 'numeric'
        ? (requirement.required_current === true
          ? records.filter(candidate => candidate.adopted_conclusion === true)
          : records)
        : (requirement.required_form === 'expanded' && route.proof_contract !== 'expanded_result_and_choice'
          ? records.filter(candidate => candidate.adopted_conclusion === true)
          : records);
      let record = null;
      let resultWitness = null;
      if (kind === 'algebraic' && route.proof_contract === 'expanded_result_and_choice') {
        for (const candidate of [...eligible].reverse()) {
          const result = completeResultWitness(cart, route, requirement, candidate.message, candidate.prior, locale);
          if (!result) continue;
          if (result.witness) { record = candidate; resultWitness = result.witness; }
          if (result.status === 'contradicted') break;
          if (record) break;
          if (result.status === 'unknown') break;
        }
        if (!record) {
          complete = false;
          break;
        }
      } else for (const candidate of [...eligible].reverse()) {
        if (kind === 'numeric') {
          const assessed = numericRequirementStatus(cart, requirement, candidate.message, candidate.prior, locale);
          if (assessed.status === 'missing') continue;
          if (assessed.status === 'verified') record = candidate;
          // Copied work is not evidence and does not erase an older genuine
          // intermediate. An adopted contradiction does supersede it.
          if (assessed.status !== 'unverified') break;
          continue;
        }
        // Once the learner makes a newer claim in this exact proof form, a
        // wrong claim owns the route state; do not resurrect an older answer.
        if (!expressionHasRequiredFormClaim(candidate.message, requirement)) continue;
        if (requirementEvidence(requirement, candidate.message, candidate.prior, locale, {
          adoptedConclusion: candidate.adopted_conclusion === true,
          conclusionCart: cart,
        })) record = candidate;
        break;
      }
      if (!record) {
        complete = false;
        break;
      }
      const priorAssistantMessages = assistantProofContext(record.prior);
      witnesses.push({
        requirement_index: requirementIndex,
        history_index: record.history_index,
        message: record.message,
        message_sha256: sha256(record.message),
        ...(record.submission ? { completed_calculation_sha256: record.submission.calculation_sha256 } : {}),
        prior_assistant_messages: priorAssistantMessages,
        prior_assistant_sha256: sha256(priorAssistantMessages),
        ...(resultWitness ? {
          result_claim_id: resultWitness.claim_id,
          result_payload_sha256: sha256(resultWitness.text),
          result_origin: resultWitness.result_origin,
          result_source_id: resultWitness.source_id,
          result_source_sha256: resultWitness.source_sha256,
        } : {}),
      });
    }
    if (!complete) continue;
    const identity = routeIdentity(cart, route);
    const receipt = {
      schema: RECEIPT_SCHEMA,
      ...(explicitContract ? { input_contract_version: 1 } : {}),
      question_id: cart.question_id,
      route_id: route.id,
      locale,
      ...identity,
      history_prefix_sha256: historyDigest(history),
      witnesses,
      conclusion: {
        history_index: history.length,
        message: String(message || ''),
        message_sha256: sha256(String(message || '')),
        ...(explicitContract && typeof currentCalculation === 'string' && currentCalculation.trim()
          ? { completed_calculation_sha256: sha256(currentCalculation) } : {}),
        ...(record.selected_choice_id ? { selected_choice_id: record.selected_choice_id } : {}),
      },
    };
    return { ...receipt, receipt_sha256: receiptDigest(receipt) };
  }
  return null;
}

/** Revalidate a persisted receipt against the current route and learner history. */
export function acceptedSolutionCompletion(cart, session) {
  if (!cart?.solution_routes) return null;
  if (solutionCompletionContractError(cart)) return null;
  const receipt = session?.solutionCompletion;
  if (!receipt || receipt.question_id !== cart.question_id) return null;
  if (cart?.problem_contract && receipt.input_contract_version !== 1) return null;
  const route = (cart.solution_routes || []).find(candidate => candidate.id === receipt.route_id);
  if (!route) return null;
  if (cart?.problem_contract && route.proof_contract === 'expanded_result_and_choice') {
    const selectedId = receipt.conclusion?.selected_choice_id;
    if (selectedId !== cart.problem_contract.mathematical_problem?.matching_choice_id) return null;
    const history = Array.isArray(session?.history) ? session.history : [];
    const index = receipt.conclusion?.history_index;
    if (!Number.isInteger(index) || index < 0) return null;
    const entry = history[index];
    if (entry && !validExplicitChoice(cart, entry, selectedId)) return null;
    if (!entry && history.length !== index) return null;
  }
  const identity = routeIdentity(cart, route);
  if (receipt.source_sha256 !== identity.source_sha256 || receipt.contract_sha256 !== identity.contract_sha256) return null;
  if (receipt.schema === SNAPSHOT_SCHEMA) {
    if (receipt.outcome_sha256 !== snapshotDigest(receipt)
      || !SHA256_PATTERN.test(String(receipt.proof_sha256 || ''))
      || !SHA256_PATTERN.test(String(receipt.conclusion_sha256 || ''))
      || !Array.isArray(receipt.requirements)
      || receipt.requirements.length !== route.evidence_requirements.length) return null;
    if (cart?.problem_contract) {
      if (receipt.input_contract_version !== 1
        || !Number.isInteger(receipt.conclusion_history_index)
        || !SHA256_PATTERN.test(String(receipt.completed_calculation_sha256 || ''))) return null;
      const history = Array.isArray(session?.history) ? session.history : [];
      const entry = history[receipt.conclusion_history_index];
      const submission = explicitCompletedCalculation(entry);
      if (!submission || submission.calculation_sha256 !== receipt.completed_calculation_sha256
        || sha256(String(entry.content || '')) !== receipt.conclusion_sha256) return null;
      if (route.proof_contract === 'expanded_result_and_choice'
        && (!validExplicitChoice(cart, entry, receipt.conclusion?.selected_choice_id)
          || entry.selected_choice.id !== receipt.conclusion.selected_choice_id)) return null;
    }
    if (receipt.provenance && !validSolutionCompletionProvenance(receipt.provenance, receipt)) return null;
    for (let index = 0; index < route.evidence_requirements.length; index += 1) {
      const fact = receipt.requirements.find(item => item?.requirement_index === index);
      if (!fact || fact.required_form !== route.evidence_requirements[index].required_form
        || !SHA256_PATTERN.test(String(fact.witness_sha256 || ''))) return null;
      if (cart?.problem_contract
        && !SHA256_PATTERN.test(String(fact.completed_calculation_sha256 || ''))) return null;
      if (route.proof_contract === 'expanded_result_and_choice'
        && (!SHA256_PATTERN.test(String(fact.result_claim_id || ''))
          || !SHA256_PATTERN.test(String(fact.result_payload_sha256 || ''))
          || !['independent', 'assisted'].includes(fact.result_origin)
          || typeof fact.result_source_id !== 'string' || !fact.result_source_id
          || !SHA256_PATTERN.test(String(fact.result_source_sha256 || '')))) return null;
      if (routeKind(route) === 'numeric'
        && (fact.type !== NUMERIC_REQUIREMENT_TYPE
          || fact.concept_id !== route.evidence_requirements[index].concept_id
          || Boolean(fact.required_current) !== Boolean(route.evidence_requirements[index].required_current))) return null;
    }
    if (routeKind(route) === 'numeric') {
      if (!Number.isInteger(receipt.conclusion_history_index) || receipt.conclusion_history_index < 0
        || !SHA256_PATTERN.test(String(receipt.history_prefix_sha256 || ''))) return null;
      const history = Array.isArray(session?.history) ? session.history : [];
      const sameLivePrefix = history.length > receipt.conclusion_history_index
        && historyDigest(history.slice(0, receipt.conclusion_history_index)) === receipt.history_prefix_sha256;
      const newer = sameLivePrefix ? history.slice(receipt.conclusion_history_index + 1) : history;
      if (numericHistoryHasContradiction(cart, newer, receipt.locale)) return null;
    }
    if (route.proof_contract === 'expanded_result_and_choice') {
      const history = Array.isArray(session?.history) ? session.history : [];
      const sameLivePrefix = Number.isInteger(receipt.conclusion_history_index)
        && historyDigest(history.slice(0, receipt.conclusion_history_index)) === receipt.history_prefix_sha256;
      const start = sameLivePrefix ? receipt.conclusion_history_index + 1 : 0;
      for (let index=start; index<history.length; index++) {
        if(history[index]?.role!=='user') continue;
        const laterMessage = cart?.problem_contract
          ? explicitCompletedCalculation(history[index])?.value || ''
          : String(history[index].content || '');
        if (!laterMessage) continue;
        const later=completeResultWitness(cart,route,route.evidence_requirements[0],
          laterMessage,history.slice(0,index),receipt.locale);
        if(later && later.status!=='validated') return null;
      }
    }
    return receipt;
  }
  if (receipt.schema !== RECEIPT_SCHEMA || receipt.receipt_sha256 !== receiptDigest(receipt)) return null;
  const history = Array.isArray(session?.history) ? session.history : [];
  let exactPrefix = false;
  if (history.length) {
    const conclusionIndex = receipt.conclusion?.history_index;
    if (!Number.isInteger(conclusionIndex) || conclusionIndex < 0) return null;
    const beforeCurrent = history.slice(0, conclusionIndex);
    // Exact, untrimmed live history has one authoritative slot for the pending
    // conclusion. A mismatching entry there is a conflict. When history has
    // been truncated or restarted, the self-contained proof below remains the
    // durable source-bound outcome and numeric indices are only audit metadata.
    exactPrefix = historyDigest(beforeCurrent) === receipt.history_prefix_sha256;
    if (exactPrefix && history.length > conclusionIndex) {
      const entry = history[conclusionIndex];
      if (entry?.role !== 'user' || String(entry.content || '') !== receipt.conclusion?.message) return null;
      if (cart?.problem_contract) {
        const submission = explicitCompletedCalculation(entry);
        if (!submission || submission.calculation_sha256 !== receipt.conclusion?.completed_calculation_sha256) return null;
      }
    }
  }
  if (!Array.isArray(receipt.witnesses) || receipt.witnesses.length !== route.evidence_requirements.length) return null;
  for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
    const witness = receipt.witnesses.find(item => item?.requirement_index === requirementIndex);
    const entry = history[witness?.history_index];
    const liveEntryRequired = exactPrefix && witness?.history_index < receipt.conclusion?.history_index;
    const liveSubmission = liveEntryRequired && cart?.problem_contract
      ? explicitCompletedCalculation(entry) : null;
    if (!witness || (liveEntryRequired && (entry?.role !== 'user'
      || (cart?.problem_contract
        ? (!liveSubmission || liveSubmission.value !== witness.message
          || liveSubmission.calculation_sha256 !== witness.completed_calculation_sha256)
        : String(entry.content || '') !== witness.message)))
      || sha256(witness.message) !== witness.message_sha256
      || sha256(witness.prior_assistant_messages) !== witness.prior_assistant_sha256
      || (routeKind(route) === 'numeric'
        ? numericRequirementStatus(
          cart,
          route.evidence_requirements[requirementIndex],
          witness.message,
          proofHistory(witness.prior_assistant_messages),
          receipt.locale,
        ).status !== 'verified'
        : route.proof_contract === 'expanded_result_and_choice'
          ? (() => {
            const result = completeResultWitness(cart, route, route.evidence_requirements[requirementIndex],
              witness.message, proofHistory(witness.prior_assistant_messages), receipt.locale)?.witness;
            return !result || result.claim_id !== witness.result_claim_id
              || sha256(result.text) !== witness.result_payload_sha256
              || result.result_origin !== witness.result_origin
              || result.source_id !== witness.result_source_id
              || result.source_sha256 !== witness.result_source_sha256;
          })()
          : !requirementEvidence(
            route.evidence_requirements[requirementIndex],
            witness.message,
            proofHistory(witness.prior_assistant_messages),
            receipt.locale,
            { adoptedConclusion: witness.history_index === receipt.conclusion?.history_index, conclusionCart: cart },
          ))) return null;
  }
  const conclusion = receipt.conclusion;
  if (routeKind(route) === 'numeric'
    && numericRouteHasContradiction(cart, conclusion?.message, receipt.locale)) return null;
  const liveConclusionIndex = exactPrefix
    ? conclusion?.history_index
    : history.findIndex(entry => entry?.role === 'user'
      && String(entry.content || '') === conclusion?.message);
  const conclusionEntry = liveConclusionIndex >= 0 ? history[liveConclusionIndex] : null;
  const conclusionSubmission = cart?.problem_contract && conclusionEntry
    ? explicitCompletedCalculation(conclusionEntry) : null;
  if ((conclusionEntry && (conclusionEntry.role !== 'user' || String(conclusionEntry.content || '') !== conclusion.message))
    || sha256(conclusion.message) !== conclusion.message_sha256
    || (cart?.problem_contract && (!SHA256_PATTERN.test(String(conclusion.completed_calculation_sha256 || ''))
      || (conclusionEntry
        ? (!conclusionSubmission || conclusionSubmission.calculation_sha256 !== conclusion.completed_calculation_sha256)
        : history.length !== conclusion.history_index)))
    || (routeKind(route) === 'algebraic'
      ? (cart?.problem_contract
        ? conclusion.selected_choice_id !== cart.problem_contract.mathematical_problem?.matching_choice_id
        : !adoptedFinalChoice(cart, conclusion.message, receipt.locale))
      : numericRequirementStatus(
        cart,
        route.evidence_requirements.at(-1),
        conclusion.message,
        proofHistory(receipt.witnesses.find(item => item.requirement_index === route.evidence_requirements.length - 1)
          ?.prior_assistant_messages || []),
        receipt.locale,
      ).status !== 'verified')) return null;
  // A later learner claim in a route proof form supersedes this receipt. This
  // is normally unreachable after completion, but makes restored/tampered live
  // histories fail closed rather than preserving stale correct work.
  // If the original conclusion was trimmed from a resumed history, every
  // learner turn still available is newer evidence than that absent boundary.
  const laterHistory = liveConclusionIndex >= 0 ? history.slice(liveConclusionIndex + 1) : history;
  for (const [availableIndex, entry] of laterHistory.entries()) {
    if (entry?.role !== 'user') continue;
    if (routeKind(route) === 'numeric'
      && numericRouteHasContradiction(cart, entry.content, receipt.locale)) return null;
    if (route.proof_contract === 'expanded_result_and_choice') {
      const laterResult = completeResultWitness(cart, route, route.evidence_requirements[0],
        String(entry.content || ''), history.slice(0, liveConclusionIndex >= 0 ? liveConclusionIndex + 1 : availableIndex), receipt.locale);
      if (laterResult && laterResult.status !== 'validated') return null;
      continue;
    }
    const laterAlgebraicMessage = route.proof_contract === 'expanded_result_and_choice'
      ? quantityAssertionText(String(entry.content || ''))
      : String(entry.content || '');
    if (route.proof_contract === 'expanded_result_and_choice' && !laterAlgebraicMessage.trim()) continue;
    for (const requirement of route.evidence_requirements) {
      if (routeKind(route) === 'numeric') {
        if (numericResultAssertionStatus(String(entry.content || ''), cart.concepts[requirement.concept_id], receipt.locale)
          === 'contradicted') return null;
      } else if (expressionHasRequiredFormClaim(laterAlgebraicMessage, requirement)
        && !requirementEvidence(requirement, laterAlgebraicMessage, history, receipt.locale)) return null;
    }
  }
  return receipt;
}

function validSolutionCompletionProvenance(provenance, receipt) {
  if (!receipt || !provenance || provenance.schema !== 'maestro.verified-solution-provenance.v1'
    || !Number.isInteger(provenance.original_turn) || provenance.original_turn < 1
    || !Number.isFinite(Date.parse(provenance.accepted_at))
    || provenance.route_id !== receipt.route_id
    || provenance.source_sha256 !== receipt.source_sha256
    || provenance.contract_sha256 !== receipt.contract_sha256
    || provenance.proof_sha256 !== (receipt.proof_sha256 || receipt.receipt_sha256)
    || !SHA256_PATTERN.test(String(provenance.provenance_sha256 || ''))) return false;
  const { provenance_sha256: ignored, ...unsigned } = provenance;
  void ignored;
  return provenance.provenance_sha256 === sha256(unsigned);
}

/** Stamp chronology once, when the server accepts and delivers a verified outcome. */
export function createSolutionCompletionProvenance(receipt, originalTurn, acceptedAt = new Date().toISOString()) {
  if (!receipt || !Number.isInteger(originalTurn) || originalTurn < 1 || !Number.isFinite(Date.parse(acceptedAt))) return null;
  const provenance = {
    schema: 'maestro.verified-solution-provenance.v1',
    original_turn: originalTurn,
    accepted_at: acceptedAt,
    route_id: receipt.route_id,
    source_sha256: receipt.source_sha256,
    contract_sha256: receipt.contract_sha256,
    proof_sha256: receipt.proof_sha256 || receipt.receipt_sha256,
  };
  return { ...provenance, provenance_sha256: sha256(provenance) };
}

/** Return only provenance bound to the currently accepted route receipt. */
export function acceptedSolutionCompletionProvenance(cart, session) {
  const receipt = acceptedSolutionCompletion(cart, session);
  const provenance = receipt?.provenance || session?.solutionCompletionProvenance;
  return validSolutionCompletionProvenance(provenance, receipt) ? provenance : null;
}

/** Export the validated route outcome without transcript text. This compact
 * local snapshot is a trusted server-owned outcome, not a reconstruction of
 * the discarded reasoning and not a cryptographic authentication mechanism. */
export function snapshotSolutionCompletion(cart, session) {
  const accepted = acceptedSolutionCompletion(cart, session);
  if (!accepted) return null;
  if (accepted.schema === SNAPSHOT_SCHEMA) return { ...accepted };
  const route = cart.solution_routes.find(candidate => candidate.id === accepted.route_id);
  const snapshot = {
    schema: SNAPSHOT_SCHEMA,
    question_id: accepted.question_id,
    route_id: accepted.route_id,
    locale: accepted.locale,
    source_sha256: accepted.source_sha256,
    contract_sha256: accepted.contract_sha256,
    proof_sha256: accepted.receipt_sha256,
    requirements: route.evidence_requirements.map((requirement, requirementIndex) => {
      const witness = accepted.witnesses.find(item => item.requirement_index === requirementIndex);
      return {
        requirement_index: requirementIndex,
        required_form: requirement.required_form,
        ...(witness.completed_calculation_sha256
          ? { completed_calculation_sha256: witness.completed_calculation_sha256 } : {}),
        ...(route.proof_contract === 'expanded_result_and_choice' ? {
          result_claim_id: witness.result_claim_id,
          result_payload_sha256: witness.result_payload_sha256,
          result_origin: witness.result_origin,
          result_source_id: witness.result_source_id,
          result_source_sha256: witness.result_source_sha256,
        } : {}),
        ...(routeKind(route) === 'numeric' ? {
          type: NUMERIC_REQUIREMENT_TYPE,
          concept_id: requirement.concept_id,
          required_current: requirement.required_current === true,
        } : {}),
        witness_sha256: witness.message_sha256,
      };
    }),
    conclusion_sha256: accepted.conclusion.message_sha256,
    ...(accepted.input_contract_version === 1 ? {
      input_contract_version: 1,
      completed_calculation_sha256: accepted.conclusion.completed_calculation_sha256,
      ...(accepted.conclusion.selected_choice_id ? { selected_choice_id: accepted.conclusion.selected_choice_id } : {}),
    } : {}),
    ...((accepted.input_contract_version === 1 || routeKind(route) === 'numeric' || route.proof_contract === 'expanded_result_and_choice') ? {
      history_prefix_sha256: accepted.history_prefix_sha256,
      conclusion_history_index: accepted.conclusion.history_index,
    } : {}),
  };
  const provenance = acceptedSolutionCompletionProvenance(cart, session);
  if (provenance) snapshot.provenance = provenance;
  return { ...snapshot, outcome_sha256: snapshotDigest(snapshot) };
}

/** Read-only, source-owned result facts derived from one accepted completion proof. */
export function acceptedAlgebraicResultFacts(cart, session, locale = DEFAULT_LOCALE) {
  const snapshot = snapshotSolutionCompletion(cart, session);
  if (!snapshot) return [];
  const route = cart?.solution_routes?.find(item => item.id === snapshot.route_id);
  const requirements = route?.evidence_requirements;
  const provenance = acceptedSolutionCompletionProvenance(cart, session);
  if (route?.proof_contract !== 'expanded_result_and_choice'
    || !provenance || !Array.isArray(requirements) || requirements.length !== 1) return [];
  const requirement = requirements[0];
  if (requirement?.type !== 'expression_equivalence' || requirement.required_form !== 'expanded'
    || !Array.isArray(snapshot.requirements) || snapshot.requirements.length !== 1) return [];
  const proof = snapshot.requirements.find(item => item?.requirement_index === 0);
  if (!proof || proof.required_form !== requirement.required_form
    || !['independent', 'assisted'].includes(proof.result_origin)
    || !/^[a-f0-9]{64}$/i.test(String(proof.result_claim_id || ''))
    || !/^[a-f0-9]{64}$/i.test(String(proof.result_payload_sha256 || ''))
    || !/^[a-f0-9]{64}$/i.test(String(proof.result_source_sha256 || ''))) return [];

  const problem = cart?.problem_contract?.mathematical_problem;
  const relationships = route.relationships;
  if (!problem || !Array.isArray(relationships)
    || problem.source_expression !== route.source_expression
    || problem.expanded_result !== requirement.expected
    || problem.matching_choice_id !== cart.final_answer) return [];
  const sourceResults = relationships.filter(item => item?.role === 'source_result');
  const choiceMatches = relationships.filter(item => item?.role === 'choice_match');
  const relationshipIds = relationships.map(item => item?.id);
  if (sourceResults.length !== 1 || choiceMatches.length !== 1
    || relationshipIds.some(id => typeof id !== 'string' || !id)
    || new Set(relationshipIds).size !== relationshipIds.length) return [];
  const sourceResult = sourceResults[0];
  const choiceMatch = choiceMatches[0];
  const variables = route.variables;
  if (!Array.isArray(variables) || !variables.length
    || sourceResult.origin !== 'source_solution' || choiceMatch.origin !== 'source_solution'
    || sourceResult.id === choiceMatch.id
    || sourceResult.input !== problem.source_expression || sourceResult.output !== requirement.expected
    || choiceMatch.input !== requirement.expected || choiceMatch.output !== requirement.expected
    || ![sourceResult.variables, choiceMatch.variables].every(list => Array.isArray(list)
      && list.length === variables.length && list.every((value, index) => value === variables[index]))) return [];
  const isEquivalent = (left, right) => {
    const verdict = evaluateExactPolynomialRelation(left, right, variables, { role: 'source_fact', ownership: 'unbound' });
    return verdict?.status === 'supported' && verdict?.relation === 'equivalent';
  };
  if (![problem.source_expression, problem.expanded_result, sourceResult.input, sourceResult.output,
    choiceMatch.input, choiceMatch.output].every(value => typeof value === 'string' && value.trim())
    || !isEquivalent(problem.source_expression, sourceResult.input)
    || !isEquivalent(sourceResult.input, sourceResult.output)
    || !isEquivalent(problem.expanded_result, sourceResult.output)
    || !isEquivalent(choiceMatch.input, choiceMatch.output)
    || !isEquivalent(choiceMatch.output, problem.expanded_result)) return [];

  const choices = Array.isArray(problem.choices) ? problem.choices : [];
  const matches = choices.filter(choice => choice?.id === problem.matching_choice_id);
  if (matches.length !== 1 || typeof matches[0].expression !== 'string'
    || !matches[0].expression.trim() || !isEquivalent(matches[0].expression, problem.expanded_result)) return [];
  const choice = matches[0];
  const display = pick(choice.display, locale).value;
  if (display && !isEquivalent(display, choice.expression)) return [];

  const value = choice.expression;
  const common = {
    turn: provenance.original_turn,
    accepted_at: provenance.accepted_at,
    route_id: route.id,
    result_origin: proof.result_origin,
    result_claim_id: proof.result_claim_id,
    result_payload_sha256: proof.result_payload_sha256,
    result_source_id: proof.result_source_id,
    result_source_sha256: proof.result_source_sha256,
    proof_sha256: snapshot.proof_sha256,
    contract_sha256: snapshot.contract_sha256,
    source_sha256: snapshot.source_sha256,
  };
  return [
    { ...common, role: 'source_result', relationship_id: sourceResult.id,
      source_reference: sourceResult.source_reference, value,
      quantity_label: pick({ en:`Expanded result: ${value}`, fr:`Résultat développé : ${value}` }, locale).value },
    { ...common, role: 'choice_match', relationship_id: choiceMatch.id,
      source_reference: choiceMatch.source_reference, choice_id: choice.id, value,
      quantity_label: pick({ en:`Matching choice ${choice.id}`, fr:`Choix correspondant ${choice.id}` }, locale).value },
  ];
}

/** Literal graph mastery or a separately validated complete solution route. */
export function isLessonComplete(cart, session) {
  if (session?.openConcernPending) return false;
  const allLit = Number.isInteger(session?.litCount) && Number.isInteger(session?.totalConcepts)
    && session.totalConcepts > 0 && session.litCount === session.totalConcepts;
  // A declared solution-route contract owns completion for this cartridge.
  // Graph-only legacy cartridges retain their historical all-lit behavior.
  if (allLit && cart?.problem_contract === undefined) return true;
  if (!cart?.solution_routes) return false;
  return Boolean(acceptedSolutionCompletion(cart, session));
}
