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
import { quantityAssertionText } from './quantity-claim-evidence.js';

const RECEIPT_SCHEMA = 'maestro.solution-completion.v1';
const SNAPSHOT_SCHEMA = 'maestro.solution-completion.snapshot.v1';
const SUPPORTED_FORMS = new Set(['expanded_square', 'expanded']);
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

function numericRequirementStatus(cart, requirement, message, history, locale) {
  const node = cart?.concepts?.[requirement.concept_id];
  if (!node?.numeric_validation) return { status: 'missing', evidence: null };
  const rawStatus = numericResultAssertionStatus(message, node, locale);
  if (rawStatus !== 'verified') return { status: rawStatus, evidence: null };
  const provenanceHistory = (Array.isArray(history) && history.some(entry => entry?.role === 'assistant'))
    ? history : [{ role: 'assistant', content: '' }];
  const independent = independentEvidenceText(node, message, provenanceHistory, locale, { learnerCandidate: true });
  const independentStatus = numericResultAssertionStatus(independent, node, locale);
  return independentStatus === 'verified'
    ? { status: 'verified', evidence: independent }
    : { status: 'unverified', evidence: null };
}

function numericHistoryHasContradiction(cart, route, history, locale) {
  return (Array.isArray(history) ? history : []).some(entry => entry?.role === 'user'
    && route.evidence_requirements.some(requirement => (
      numericResultAssertionStatus(String(entry.content || ''), cart.concepts[requirement.concept_id], locale)
        === 'contradicted'
    )));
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

/** Validate optional solution-route declarations without mutating the cartridge. */
export function solutionCompletionContractError(cart) {
  if (cart?.solution_routes === undefined) return null;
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
    if (!Array.isArray(route.evidence_requirements) || route.evidence_requirements.length < 2) {
      return `${at}.evidence_requirements must contain intermediate and final proof`;
    }
    const kind = routeKind(route);
    if (!kind) return `${at}.evidence_requirements must use one supported proof type`;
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
    if (!forms.has('expanded_square') || !forms.has('expanded')) {
      return `${at} must require expanded_square intermediate proof and expanded final proof`;
    }
  }
  return null;
}

/** Describe a source-validated alternate route for teaching only. This query
 * never writes session state, issues a completion receipt, or changes mastery. */
export function solutionRouteTeachingContext(cart, session, message, locale = DEFAULT_LOCALE) {
  if (!cart?.solution_routes || solutionCompletionContractError(cart)) return null;
  const history = Array.isArray(session?.history) ? session.history : [];
  const records = history.map((entry, historyIndex) => ({ entry, historyIndex }))
    .filter(record => record.entry?.role === 'user')
    .map(record => ({
      history_index: record.historyIndex,
      message: String(record.entry.content || ''),
      prior: history.slice(0, record.historyIndex),
      current: false,
    }));
  records.push({
    history_index: history.length,
    message: String(message || ''),
    prior: history,
    current: true,
  });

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
    return { route, routeIndex, requirements };
  }).filter(candidate => candidate.requirements.some(requirement => (
    requirement.required_form === 'expanded_square' && requirement.status === 'verified'
  ))).sort((left, right) => (
    right.requirements.filter(item => item.status === 'verified').length
      - left.requirements.filter(item => item.status === 'verified').length
      || left.routeIndex - right.routeIndex
  ));

  const selected = candidates[0];
  if (!selected) return null;
  const next = selected.requirements.find(requirement => requirement.status !== 'verified') || null;
  return {
    route_id: selected.route.id,
    label: pick(selected.route.label, locale).value || pick(selected.route.label, 'en').value,
    requirements: selected.requirements,
    next_required_form: next?.required_form || null,
    source_expression: selected.route.source_expression,
    teaching_explanation: pick(selected.route.teaching_explanation, locale).value || '',
    teaching_prompt: next ? pick(selected.route.evidence_requirements[next.requirement_index].teaching_prompt, locale).value || '' : '',
  };
}

/** Build a deterministic, non-mutating completion receipt for one current turn. */
export function assessSolutionCompletion(cart, session, message, locale = DEFAULT_LOCALE) {
  if (!cart?.solution_routes) return null;
  if (solutionCompletionContractError(cart)) return null;
  const history = Array.isArray(session?.history) ? session.history : [];
  const records = history.map((entry, historyIndex) => ({ entry, historyIndex }))
    .filter(record => record.entry?.role === 'user')
    .map(record => ({
      history_index: record.historyIndex,
      message: String(record.entry.content || ''),
      prior: history.slice(0, record.historyIndex),
    }));
  records.push({
    history_index: history.length, message: String(message || ''), prior: history, adopted_conclusion: true,
  });

  for (const route of cart.solution_routes) {
    const kind = routeKind(route);
    if (kind === 'algebraic' && !adoptedFinalChoice(cart, message, locale)) continue;
    const witnesses = [];
    let complete = true;
    for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
      const requirement = route.evidence_requirements[requirementIndex];
      const eligible = kind === 'numeric'
        ? (requirement.required_current === true
          ? records.filter(candidate => candidate.adopted_conclusion === true)
          : records)
        : (requirement.required_form === 'expanded'
          ? records.filter(candidate => candidate.adopted_conclusion === true)
          : records);
      let record = null;
      for (const candidate of [...eligible].reverse()) {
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
        prior_assistant_messages: priorAssistantMessages,
        prior_assistant_sha256: sha256(priorAssistantMessages),
      });
    }
    if (!complete) continue;
    const identity = routeIdentity(cart, route);
    const receipt = {
      schema: RECEIPT_SCHEMA,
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
  const route = (cart.solution_routes || []).find(candidate => candidate.id === receipt.route_id);
  if (!route) return null;
  const identity = routeIdentity(cart, route);
  if (receipt.source_sha256 !== identity.source_sha256 || receipt.contract_sha256 !== identity.contract_sha256) return null;
  if (receipt.schema === SNAPSHOT_SCHEMA) {
    if (receipt.outcome_sha256 !== snapshotDigest(receipt)
      || !SHA256_PATTERN.test(String(receipt.proof_sha256 || ''))
      || !SHA256_PATTERN.test(String(receipt.conclusion_sha256 || ''))
      || !Array.isArray(receipt.requirements)
      || receipt.requirements.length !== route.evidence_requirements.length) return null;
    for (let index = 0; index < route.evidence_requirements.length; index += 1) {
      const fact = receipt.requirements.find(item => item?.requirement_index === index);
      if (!fact || fact.required_form !== route.evidence_requirements[index].required_form
        || !SHA256_PATTERN.test(String(fact.witness_sha256 || ''))) return null;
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
      if (numericHistoryHasContradiction(cart, route, newer, receipt.locale)) return null;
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
    if (exactPrefix
      && history.length > conclusionIndex
      && (history[conclusionIndex]?.role !== 'user'
        || String(history[conclusionIndex].content || '') !== receipt.conclusion?.message)) return null;
  }
  if (!Array.isArray(receipt.witnesses) || receipt.witnesses.length !== route.evidence_requirements.length) return null;
  for (let requirementIndex = 0; requirementIndex < route.evidence_requirements.length; requirementIndex += 1) {
    const witness = receipt.witnesses.find(item => item?.requirement_index === requirementIndex);
    const entry = history[witness?.history_index];
    const liveEntryRequired = exactPrefix && witness?.history_index < receipt.conclusion?.history_index;
    if (!witness || (liveEntryRequired && (entry?.role !== 'user' || String(entry.content || '') !== witness.message))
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
        : !requirementEvidence(
          route.evidence_requirements[requirementIndex],
          witness.message,
          proofHistory(witness.prior_assistant_messages),
          receipt.locale,
          { adoptedConclusion: witness.history_index === receipt.conclusion?.history_index, conclusionCart: cart },
        ))) return null;
  }
  const conclusion = receipt.conclusion;
  const liveConclusionIndex = exactPrefix
    ? conclusion?.history_index
    : history.findIndex(entry => entry?.role === 'user'
      && String(entry.content || '') === conclusion?.message);
  const conclusionEntry = liveConclusionIndex >= 0 ? history[liveConclusionIndex] : null;
  if ((conclusionEntry && (conclusionEntry.role !== 'user' || String(conclusionEntry.content || '') !== conclusion.message))
    || sha256(conclusion.message) !== conclusion.message_sha256
    || (routeKind(route) === 'algebraic'
      ? !adoptedFinalChoice(cart, conclusion.message, receipt.locale)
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
  for (const entry of liveConclusionIndex >= 0 ? history.slice(liveConclusionIndex + 1) : []) {
    if (entry?.role !== 'user') continue;
    for (const requirement of route.evidence_requirements) {
      if (routeKind(route) === 'numeric') {
        if (numericResultAssertionStatus(String(entry.content || ''), cart.concepts[requirement.concept_id], receipt.locale)
          === 'contradicted') return null;
      } else if (expressionHasRequiredFormClaim(String(entry.content || ''), requirement)
        && !requirementEvidence(requirement, String(entry.content || ''), history, receipt.locale)) return null;
    }
  }
  return receipt;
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
        ...(routeKind(route) === 'numeric' ? {
          type: NUMERIC_REQUIREMENT_TYPE,
          concept_id: requirement.concept_id,
          required_current: requirement.required_current === true,
        } : {}),
        witness_sha256: witness.message_sha256,
      };
    }),
    conclusion_sha256: accepted.conclusion.message_sha256,
    ...(routeKind(route) === 'numeric' ? {
      history_prefix_sha256: accepted.history_prefix_sha256,
      conclusion_history_index: accepted.conclusion.history_index,
    } : {}),
  };
  return { ...snapshot, outcome_sha256: snapshotDigest(snapshot) };
}

/** Literal graph mastery or a separately validated complete solution route. */
export function isLessonComplete(cart, session) {
  const allLit = Number.isInteger(session?.litCount) && Number.isInteger(session?.totalConcepts)
    && session.totalConcepts > 0 && session.litCount === session.totalConcepts;
  if (allLit) return true;
  if (!cart?.solution_routes) return false;
  return Boolean(acceptedSolutionCompletion(cart, session));
}
