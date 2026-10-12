import { createHash } from 'node:crypto';
import { pick, DEFAULT_LOCALE } from './i18n.js';
import { evaluateTutorReply } from './tutor-math-guard.js';
import { isRepeatedTutorReply, ineffectiveRepeatReason, replyFingerprint } from './scaffold-escalation.js';
import { authoredSolutionRouteSupport, assessSolutionRouteTurn, boundSolutionPathEntries, learnerRequestsRouteComparison, solutionRouteTeachingContext } from './solution-completion.js';
import { authoredClarificationTriggerSpecificity, matchedAuthoredClarifications } from './tutor-prompt.js';
import { tutorTeachesListedMisconception } from './tutor-claim-guard.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';
import { findNumericMismatchFeedback } from './concept-evidence.js';
import { matchedIdentityClarification, matchedMisconceptionEquations } from './misconception-equation-evidence.js';
import { classifyStudentMove, studentMoveNeedsSupport } from './student-move-classifier.js';

const DEFAULT_LIMIT = 24;
const STUDENT_DELIVERY_RECEIPTS = new WeakSet();
const OPEN_CONCERN_SUPPORT_KINDS = new Set([
  'clarification', 'clarification_variant', 'misconception', 'numeric_correction',
]);

/** A concern catalog is usable only when it contains directly relevant source
 * teaching or correction. Generic step scaffolds do not qualify. */
export function hasAuthoredOpenConcernSupport(catalog = []) {
  return Array.isArray(catalog) && catalog.some(item => (
    (item?.conceptId && OPEN_CONCERN_SUPPORT_KINDS.has(item.kind))
    || item?.kind === 'alternative_route_teaching_followup'
  ));
}

/** One bank-wide contract. Omission means the shared default, never legacy delivery. */
export function authoredTeachingDeliveryError(value) {
  if (value === undefined || value === 'authored_selection') return null;
  return 'teaching_delivery must be "authored_selection" when declared';
}

export function usesAuthoredTeachingSelection(cart) {
  return authoredTeachingDeliveryError(cart?.teaching_delivery) === null;
}

function localized(value, locale) {
  return String(pick(value, locale).value || '').trim();
}

function sha256(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

/** Resolve only an entry emitted by the compiler-owned student-copy catalog. */
export function resolveStudentDeliveryCopy(cart, sourceId, locale = DEFAULT_LOCALE) {
  if (!cart?.problem_contract || typeof sourceId !== 'string') return null;
  const entry = cart.student_copy_catalog?.find(item => item.id === sourceId && item.source_id === sourceId);
  const text = entry ? localized(entry.text, locale) : '';
  if (!entry || !text) return null;
  return { source_id: entry.source_id, role: entry.role, source_path: entry.source_path,
    concept_id: entry.concept_id || null, text,
    source_sha256: sha256(`${entry.role}\n${entry.source_path}\n${text}`),
    catalog_sha256: sha256(JSON.stringify(cart.student_copy_catalog)) };
}

function finalizedDeliverySupportFact(source, text, locale, turn) {
  if (!source) return null;
  const fact = { schema: 'maestro.delivered-support-fact.v1', source_id: source.source_id,
    role: source.role, source_path: source.source_path, source_sha256: source.source_sha256,
    catalog_sha256: source.catalog_sha256, concept_id: source.concept_id || null,
    locale, text, text_sha256: sha256(text), turn };
  return Object.freeze({ ...fact, binding_sha256: sha256(JSON.stringify(fact)) });
}

/** Return only the immutable fact carried by a receipt created in this module. */
export function studentDeliverySupportFact(receipt) {
  return receipt && STUDENT_DELIVERY_RECEIPTS.has(receipt) ? receipt.delivery_support_fact || null : null;
}

export function renderStudentDeliveryNotice(descriptor, locale = DEFAULT_LOCALE) {
  const notices = {
    source_unavailable: {
      en: 'I cannot verify a source-backed response to this message right now. Please try again.',
      fr: 'Je ne peux pas vérifier une réponse fondée sur la source pour ce message pour le moment. Réessaie.',
    },
    attribution_unassessed: {
      en: 'I could not confirm whether the question in that message is yours, so I am leaving it unassessed.',
      fr: 'Je n’ai pas pu confirmer que la question de ce message est la tienne; je la laisse donc sans attribution.',
    },
  };
  return notices[descriptor]?.[locale] || null;
}

/** A neutral clarification is available only for the exact unknown span assessed
 * on this turn. Reassess from the bound prehistory when minting its receipt. */
export function exactUnknownWorkClarification(message, claim, locale = DEFAULT_LOCALE) {
  if (typeof message !== 'string' || claim?.assessment !== 'unknown'
    || claim?.syntax !== 'unsupported' || typeof claim.id !== 'string'
    || !Number.isInteger(claim.raw_start) || !Number.isInteger(claim.raw_end)
    || claim.raw_end <= claim.raw_start
    || message.slice(claim.raw_start, claim.raw_end) !== claim.raw_span) return null;
  const template = pick({
    en: 'I read “{span}”, but I cannot tell what you intended it to mean. What does it represent?',
    fr: 'Je lis « {span} », mais je ne peux pas déterminer ce que tu voulais dire. Que représente cette notation?',
  }, locale).value;
  return template.replace('{span}', claim.raw_span);
}

export function currentWorkDisposition(cart, message, assessment) {
  const claims = assessment?.claims || [];
  const exact = claim => typeof claim?.id === 'string'
    && Number.isInteger(claim.raw_start) && Number.isInteger(claim.raw_end)
    && message.slice(claim.raw_start, claim.raw_end) === claim.raw_span;
  const unknown = claims.find(claim => exact(claim)
    && claim.assessment === 'unknown' && claim.syntax === 'unsupported');
  if (unknown) return { kind: 'unknown_exact_span', claim: unknown };
  const supported = claims.filter(claim => exact(claim) && claim.role === 'adopted'
    && ['relationship', 'whole_result'].includes(claim.ownership)
    && claim.assessment === 'validated' && claim.syntax === 'supported'
    && claim.math_verdict?.status === 'supported'
    && ['independent', 'tutor_supplied'].includes(claim.provenance)
    && !assessment.observed_errors?.includes(claim.id));
  const observations = cart?.problem_contract?.learning_objectives?.observations || [];
  const owned = supported.map(claim => {
    const matches = observations.filter(item => item.relationship_id === claim.declaration_id
      && cart?.concepts?.[item.concept_id]);
    return matches.length === 1 ? { claim, conceptId: matches[0].concept_id } : null;
  }).filter(Boolean);
  if (owned.length === 1) return { kind: 'supported_source_claim', ...owned[0] };
  return { kind: 'assessment_insufficient', claim_count: supported.length };
}

/** Choose source help belonging to the assessed concept, never to a pending
 * question or whichever concept became active after graph advancement. */
export function selectCurrentWorkSource({ cart, session, message, locale, disposition } = {}) {
  const owner = disposition?.conceptId;
  if (!owner || !cart?.concepts?.[owner]) return null;
  const context = { cart, session, studentMessage: message, activeStepId: owner, locale,
    deliveredSourceIds: new Set((session.analytics?.events || [])
      .filter(event => event?.type === 'teaching_support')
      .flatMap(event => [event.source_id, event.authored_source_id]).filter(Boolean)),
    deliveredAuthored: new Set((session.history || []).filter(item => item?.role === 'assistant')
      .map(item => replyFingerprint(item.content)).filter(Boolean)) };
  const transformationId = (cart.problem_contract?.learning_objectives?.observations || [])
    .find(item => item.concept_id === owner && item.relationship_id === disposition?.claim?.declaration_id)
    ?.transformation_id;
  const ids = [
    `concepts.${owner}.formula_explanation`,
    transformationId ? `problem_contract.transformations.items.${transformationId}.teaching_support` : null,
    `concepts.${owner}.recovery_scaffold`,
  ].filter(Boolean);
  for (const id of ids) {
    const entry = cart.student_copy_catalog?.find(item => item.id === id && item.concept_id === owner);
    if (!entry) continue;
    const candidates = [];
    addCandidate(candidates, new Set(), { id, text: localized(entry.text, locale),
      conceptId: owner, kind: entry.role }, context);
    if (candidates[0]) return candidates[0];
  }
  return null;
}

function evaluatorCorrection(cart, message, history, locale, turn, claimId) {
  if (!cart?.problem_contract || typeof claimId !== 'string' || !Array.isArray(history)) return null;
  const assessment = assessSolutionRouteTurn(cart, message, history, locale, turn);
  const claim = assessment.claims.find(item => item.id === claimId
    && assessment.observed_errors.includes(item.id)
    && item.role === 'adopted' && item.provenance === 'independent'
    && ['whole_result', 'relationship'].includes(item.ownership)
    && item.assessment === 'contradicted' && item.syntax === 'supported'
    && item.witness && item.reference_expression && item.source_id && item.source_sha256);
  if (!claim || !Number.isFinite(claim.witness.source_value)
    || !Number.isFinite(claim.witness.claimed_value)
    || claim.witness.source_value === claim.witness.claimed_value) return null;
  const values = Object.entries(claim.witness.variable_values || {}).sort(([a], [b]) => a.localeCompare(b));
  if (!values.length || values.some(([name, value]) => !/^[A-Za-z][A-Za-z0-9_]*$/u.test(name)
    || !Number.isFinite(value))) return null;
  const at = values.map(([name, value]) => `${name} = ${value}`).join(', ');
  const text = pick({
    en: `At ${at}, the reference expression is ${claim.witness.source_value} and the claimed result is ${claim.witness.claimed_value}. These values differ, so this equality is not true. Check the relationship between the two expressions.`,
    fr: `Pour ${at}, l’expression de référence vaut ${claim.witness.source_value} et le résultat affirmé vaut ${claim.witness.claimed_value}. Ces valeurs diffèrent; cette égalité n’est donc pas vraie. Vérifie le lien entre les deux expressions.`,
  }, locale).value;
  const proof = { claim_id: claim.id, source_id: claim.source_id, source_sha256: claim.source_sha256,
    reference_expression: claim.reference_expression, witness: claim.witness, role: claim.role,
    provenance: claim.provenance, ownership: claim.ownership, assessment: claim.assessment,
    syntax: claim.syntax, payload_sha256: sha256(JSON.stringify(claim)) };
  return { text, proof };
}

export function createStudentDeliveryReceipt({ cart, sourceId = null, notice = null, evaluatorCorrectionClaimId = null,
  unknownWorkClaimId = null, text, locale,
  session, message, requestId, turn } = {}) {
  const resolvedSource = sourceId ? resolveStudentDeliveryCopy(cart, sourceId, locale) : null;
  const source = resolvedSource ? Object.freeze(resolvedSource) : null;
  const prefix = Array.isArray(session?.history) ? session.history.slice() : [];
  const correction = evaluatorCorrectionClaimId
    ? evaluatorCorrection(cart, message, prefix, locale, turn, evaluatorCorrectionClaimId) : null;
  const assessed = unknownWorkClaimId ? assessSolutionRouteTurn(cart, message, prefix, locale, turn) : null;
  const unknown = assessed?.claims?.find(claim => claim.id === unknownWorkClaimId
    && claim.assessment === 'unknown' && claim.syntax === 'unsupported');
  const unknownText = unknown ? exactUnknownWorkClarification(message, unknown, locale) : null;
  const expected = source?.text || correction?.text || unknownText || renderStudentDeliveryNotice(notice, locale);
  if (!expected || expected !== text || !session || typeof message !== 'string'
    || typeof requestId !== 'string' || !Number.isInteger(turn)) return null;
  const receipt = Object.freeze({ source, notice: source || correction || unknownText ? null : notice,
    unknown_work: unknownText ? Object.freeze({ claim_id: unknown.id, raw_span: unknown.raw_span,
      raw_start: unknown.raw_start, raw_end: unknown.raw_end,
      prehistory_count: prefix.length, prehistory_sha256: sha256(JSON.stringify(prefix)) }) : null,
    delivery_support_fact: finalizedDeliverySupportFact(source, text, locale, turn),
    evaluator_correction: correction ? Object.freeze({ ...correction.proof,
      prehistory_count: prefix.length, prehistory_sha256: sha256(JSON.stringify(prefix)) }) : null, text,
    text_sha256: sha256(text), message, request_id: requestId, turn, locale,
    draft_session: session, catalog_sha256: source?.catalog_sha256 || sha256(JSON.stringify(cart?.student_copy_catalog || [])) });
  STUDENT_DELIVERY_RECEIPTS.add(receipt);
  return receipt;
}

export function verifyStudentDeliveryReceipt(receipt, { cart, session, message, requestId, turn,
  text, phase = 'precommit' } = {}) {
  if (!receipt || !STUDENT_DELIVERY_RECEIPTS.has(receipt) || receipt.draft_session !== session
    || receipt.message !== message || receipt.request_id !== requestId || receipt.turn !== turn
    || receipt.text !== text || receipt.text_sha256 !== sha256(text)
    || receipt.catalog_sha256 !== sha256(JSON.stringify(cart?.student_copy_catalog || []))) return false;
  if (receipt.source) {
    const current = resolveStudentDeliveryCopy(cart, receipt.source.source_id, receipt.locale);
    if (!current || current.role !== receipt.source.role || current.text !== text
      || current.concept_id !== receipt.source.concept_id
      || current.source_sha256 !== receipt.source.source_sha256
      || current.catalog_sha256 !== receipt.source.catalog_sha256) return false;
  } else if (receipt.evaluator_correction) {
    const proof = receipt.evaluator_correction;
    const history = session?.history || [];
    const expectedHistoryLength = phase === 'precommit' ? proof.prehistory_count
      : phase === 'published' ? proof.prehistory_count + 2 : -1;
    if (history.length !== expectedHistoryLength) return false;
    const prefix = history.slice(0, proof.prehistory_count);
    if (prefix.length !== proof.prehistory_count
      || sha256(JSON.stringify(prefix)) !== proof.prehistory_sha256) return false;
    const corrected = evaluatorCorrection(cart, message, prefix, receipt.locale, turn, proof.claim_id);
    if (!corrected || corrected.text !== text || sha256(JSON.stringify(corrected.proof)) !== sha256(JSON.stringify({
      claim_id: proof.claim_id, source_id: proof.source_id, source_sha256: proof.source_sha256,
      reference_expression: proof.reference_expression, witness: proof.witness, role: proof.role,
      provenance: proof.provenance, ownership: proof.ownership, assessment: proof.assessment,
      syntax: proof.syntax, payload_sha256: proof.payload_sha256,
    }))) return false;
  } else if (receipt.unknown_work) {
    const proof = receipt.unknown_work;
    const history = session?.history || [];
    const expectedLength = phase === 'precommit' ? proof.prehistory_count
      : phase === 'published' ? proof.prehistory_count + 2 : -1;
    const prefix = history.slice(0, proof.prehistory_count);
    if (history.length !== expectedLength || prefix.length !== proof.prehistory_count
      || sha256(JSON.stringify(prefix)) !== proof.prehistory_sha256) return false;
    const assessed = assessSolutionRouteTurn(cart, message, prefix, receipt.locale, turn);
    const claim = assessed.claims.find(item => item.id === proof.claim_id
      && item.raw_span === proof.raw_span && item.raw_start === proof.raw_start
      && item.raw_end === proof.raw_end && item.assessment === 'unknown'
      && item.syntax === 'unsupported');
    if (exactUnknownWorkClarification(message, claim, receipt.locale) !== text) return false;
  } else if (renderStudentDeliveryNotice(receipt.notice, receipt.locale) !== text) return false;
  const turns = Number(session?.analytics?.turns) || 0;
  if (phase === 'precommit' ? turns + 1 !== turn : turns !== turn) return false;
  if (phase === 'published') {
    const history = session.history || [];
    if (history.at(-1)?.role !== 'assistant' || history.at(-1)?.content !== text
      || history.at(-2)?.role !== 'user' || history.at(-2)?.content !== message) return false;
  }
  return true;
}

function words(value) {
  const stopWords = new Set(['a', 'about', 'after', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'before',
    'but', 'by', 'do', 'does', 'for', 'from', 'had', 'has', 'have', 'how', 'i', 'if', 'in', 'into', 'is',
    'it', 'just', 'me', 'more', 'not', 'of', 'on', 'or', 'our', 'so', 'that', 'the', 'then', 'there',
    'these', 'this', 'to', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'with',
    'would', 'you', 'your', 'de', 'des', 'du', 'et', 'la', 'le', 'les', 'un', 'une', 'dans', 'pour',
    'par', 'est', 'sont', 'que', 'qui', 'quoi', 'comment', 'ou', 'où', 'mais', 'sur', 'avec']);
  return new Set((String(value || '').toLocaleLowerCase().match(/[\p{L}]+/gu) || [])
    .map(word => word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word)
    .filter(word => !stopWords.has(word)));
}

function learnerAsksAboutMathematicalWork(message = '') {
  const text = String(message || '');
  const numericPair = '\\d[\\d ,]*';
  const operation = new RegExp(`${numericPair}\\s*(?:[+×÷*/^−-])\\s*${numericPair}`, 'u');
  const equality = new RegExp(`${numericPair}\\s*(?:=|≈)\\s*${numericPair}`, 'u');
  const asksAboutUnitsOrRatios = /\b(?:rate|ratio|average|units?|dimensionless|taux|rapport|moyen(?:ne)?|unités?)\b/iu.test(text);
  return /[?？]/u.test(text) && ((operation.test(text) && equality.test(text)) || asksAboutUnitsOrRatios);
}

export function questionFocusText(studentMessage = '') {
  // Split complete sentences before filtering, otherwise a sole question at
  // the end keeps every preceding calculation in the selector's focus text.
  // Keep each interrogative sentence intact so its quantities and condition
  // remain available for source matching.
  const questions = String(studentMessage || '').split(/(?<=[.!?？])\s+(?=[\p{Lu}\d“"'])/u)
    .filter(part => /[?？]/u.test(part));
  return questions.length ? questions.join(' ') : String(studentMessage || '');
}

function relevance(candidate, activeStepId, studentMessage, cart, { prioritizeActiveStep = true } = {}) {
  const concept = candidate.conceptId ? cart?.concepts?.[candidate.conceptId] : null;
  const supportText = candidate.kind === 'misconception'
    ? `${localized(concept?.description, DEFAULT_LOCALE)} ${candidate.text || ''}` : '';
  const source = `${candidate.conceptId || ''} ${candidate.id || ''} ${supportText}`.toLowerCase();
  const sourceWords = words(source);
  // A current graph step is not the owner of every mixed-turn question.
  // When the learner asks explicitly, rank against the question clause rather
  // than their whole worked solution or the currently blocked concept.
  let score = prioritizeActiveStep && candidate.conceptId === activeStepId ? 1000 : 0;
  for (const word of words(studentMessage)) if (sourceWords.has(word)) score += 2;
  // Current-step recovery is the default tie-breaker; source path is stable.
  if (prioritizeActiveStep && candidate.kind === 'recovery_scaffold'
    && candidate.conceptId === activeStepId) score += 20;
  return score;
}

function directAuthoredTopics(cart, studentMessage, locale = DEFAULT_LOCALE) {
  // A lexical method-comparison label must not suppress a directly matched
  // cartridge clarification. A verified solution-route explanation is chosen
  // earlier by its own evidence-aware owner; otherwise the learner's named
  // relationship remains the best source for the answer.
  const topics = new Set(matchedAuthoredClarifications(cart, studentMessage, locale).map(item => item.topic));
  const anchors = cart?.conversation_anchors?.clarification_responses || {};
  if (/[?？]/u.test(studentMessage)) {
    const normalizedMessage = String(studentMessage).toLocaleLowerCase();
    const asksSquareMiddleTerm = /\b(?:why|where)\b[^?\n]{0,120}\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b|\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b[^?\n]{0,120}\b(?:come\s+from|there|appear|missing)\b/iu.test(normalizedMessage);
    if (asksSquareMiddleTerm && Object.hasOwn(anchors, 'square_binomial')) topics.add('square_binomial');
    const asksSignCheck = /\b(?:signs?|negative\s+(?:times|multiplied\s+by)\s+negative|did\s+i\s+(?:handle|get|do).*sign|double-check.*(?:negative|sign)|signe|n[ée]gatif)\b/iu.test(normalizedMessage);
    if (asksSignCheck && Object.hasOwn(anchors, 'sign_errors')) topics.add('sign_errors');
  }
  return topics;
}

function clarificationTriggerSpecificity(candidate, cart, studentMessage, locale = DEFAULT_LOCALE) {
  const match = String(candidate?.id || '').match(/^conversation_anchors\.clarification_responses\.([^.]+)/u);
  const clarification = match ? cart?.conversation_anchors?.clarification_responses?.[match[1]] : null;
  if (!clarification) return 0;
  // Cartridge trigger phrases and structured term groups both encode the
  // relationship the learner named; keep one shared score for arbitration.
  return authoredClarificationTriggerSpecificity(clarification, studentMessage, locale);
}

// A question about the origin of a *named, authored result* is not a request
// to compare methods. Bind the number to the question clause and to exactly
// one declared quantity before offering that quantity's worked explanation.
function numericProvenanceOwner(cart, studentMessage, locale) {
  const questions = String(studentMessage || '').split(/(?<=[?？])\s+/u)
    .filter(part => /[?？]/u.test(part));
  const asksOrigin = locale === 'fr'
    ? /\b(?:d['’]où|comment|provenance|obtenu|calculé|vient)\b/iu
    : /\b(?:where|how|came\s+from|come\s+from|derive[ds]?|obtain(?:ed)?|calculated?)\b/iu;
  const matches = [];
  for (const [conceptId, concept] of Object.entries(cart?.concepts || {})) {
    const expected = concept?.numeric_validation?.expected;
    const explanation = localized(concept?.formula_explanation, locale);
    if (typeof expected !== 'number' || !Number.isFinite(expected) || !explanation) continue;
    const plain = String(expected);
    const grouped = plain.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const forms = [...new Set([plain, plain.replace('.', ','), grouped,
      grouped.replace(/,/g, ' '), grouped.replace(/,/g, '\u00a0')])];
    const values = forms.map(form => new RegExp(`(?<![\\d.,])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d.,])`, 'u'));
    if (questions.some(question => asksOrigin.test(question) && values.some(value => value.test(question)))) {
      matches.push({ conceptId, explanation });
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Return matched, source-authored clarification already delivered in this session.
 * The caller uses this as a routing signal: a still-open, repeated question needs a
 * responsive tutor turn, not an unrelated unused catalogue item.
 */
export function previouslyDeliveredDirectConcern(cart, session, studentMessage, locale = DEFAULT_LOCALE) {
  if (!cart || !session || !/[?？]/u.test(String(studentMessage || ''))) return null;
  const topics = directAuthoredTopics(cart, studentMessage, locale);
  if (!topics.size) return null;
  const anchors = cart.conversation_anchors?.clarification_responses || {};
  const historyReplies = new Set((session.history || []).filter(entry => entry?.role === 'assistant')
    .map(entry => replyFingerprint(entry.content)).filter(Boolean));
  const repeated = [];
  for (const topic of topics) {
    const value = anchors[topic];
    const replies = [localized(value, locale), ...(Array.isArray(value?.variants)
      ? value.variants.map(variant => localized(variant, locale)) : [])].filter(Boolean);
    if (replies.length && replies.every(reply => historyReplies.has(replyFingerprint(reply)))) {
      repeated.push({ topic, explanations: replies });
    }
  }
  return repeated.length === topics.size
    ? { topics: repeated.map(item => item.topic), explanations: repeated.flatMap(item => item.explanations) }
    : null;
}

/** An explicit question comparing solution methods, not merely a mention of one. */
export function learnerAsksMethodComparison(message = '') {
  const text = String(message || '');
  if (!/[?？]/u.test(text)) return false;
  const namesMethod = /\b(?:way|method|route|approach|shortcut|steps?|products?|multiplications?|term\s+by\s+term|foil|combine|combining|expand(?:ing)?\s+(?:each|both|separately)|multiply(?:ing)?\s+(?:the\s+)?(?:binomials|brackets|linear\s+expressions)\s+first|square\s+the\s+(?:product|result|trinomial)|façon|méthode|voie|approche|raccourci|étapes|produits|multiplications|combiner|développer\s+(?:chaque|les\s+deux|séparément)|multiplier\s+d['’]abord|élever\s+le\s+(?:produit|résultat|trinôme)\s+au\s+carré)\b/iu.test(text);
  if (!namesMethod) return false;
  return /\b(?:why\s+not|instead|rather|another|different|alternative|shortcut|smarter|quicker|shorter|simpler|easier|better|faster|longer|fewer|more|less|advantage|prefer|compared?|comparison|inherently|compulsory|required|error[- ]prone|familiar|habit|valid|same\s+(?:work|arithmetic)|different\s+(?:order|sequence)|pourquoi\s+pas|plutôt|autre|différent|alternative|raccourci|rapide|courte|simple|facile|efficace|intelligente|meilleure|longue|moins|plus|avantage|préfér|compar|obligatoire|nécessaire|risqu|famili)\b/iu.test(text);
}

/** A request to verify an expansion without simply repeating the full route. */
export function learnerAsksExpansionCheck(message = '') {
  const text = String(message || '');
  return /[?？]/u.test(text)
    && /\b(?:check|verify|double[- ]check|recheck|make\s+sure|vérifi|contrôl)\b/iu.test(text)
    && /\b(?:without|instead\s+of|another\s+way|different\s+way|quick(?:ly)?|redo(?:ing)?|repeat(?:ing)?|refaire|sans|autrement|rapide)\b/iu.test(text)
    && /\b(?:expand|expansion|polynomial|trinomial|expression|sign|développ|polynôme|trinôme|expression|signe)\b/iu.test(text);
}

function addCandidate(out, seen, candidate, context, { retainDeclaredKnowledge = false } = {}) {
  let text = String(candidate.text || '').trim();
  let studentCopyEntry = null;
  if (context.cart?.problem_contract) {
    studentCopyEntry = context.cart.student_copy_catalog?.find(entry => entry.id === candidate.id) || null;
    const authorizedText = studentCopyEntry ? localized(studentCopyEntry.text, context.locale) : '';
    if (!studentCopyEntry || !authorizedText || authorizedText !== text) return;
    text = authorizedText;
    candidate = { ...candidate, sourceIdentity: studentCopyEntry.source_id, sourceRole: studentCopyEntry.role };
  }
  const seenKey = retainDeclaredKnowledge ? candidate.id : text;
  if (!text || seen.has(seenKey) || (!retainDeclaredKnowledge && context.deliveredSourceIds?.has(candidate.id))) return;
  if (!retainDeclaredKnowledge && context.deliveredAuthored?.has(replyFingerprint(text))) return;
  const guard = evaluateTutorReply(text, {
    cart: context.cart,
    activeStepId: context.activeStepId,
    session: context.session,
    studentMessage: context.studentMessage,
    locale: context.locale,
    requireActiveQuestion: false,
  });
  if (!guard.allow) return;
  if (!retainDeclaredKnowledge && context.session && (isRepeatedTutorReply(context.session, text)
    || ineffectiveRepeatReason(context.session, text, context.repeatContext || {}))) return;
  seen.add(seenKey);
  const concept = candidate.conceptId ? context.cart?.concepts?.[candidate.conceptId] : null;
  const misconceptionFocus = candidate.kind === 'misconception'
    ? String(candidate.id || '').split('.').at(-1).replace(/_/g, ' ')
    : '';
  const conceptDescription = concept ? localized(concept.description, context.locale) : null;
  out.push({ id: candidate.id, text, conceptId: candidate.conceptId || studentCopyEntry?.concept_id || null, kind: candidate.kind,
    ...(studentCopyEntry ? { studentCopyEntry, sourceIdentity: studentCopyEntry.source_id,
      sourceRole: studentCopyEntry.role } : {}),
    ...(candidate.mathAssessment ? { mathAssessment: candidate.mathAssessment } : {}),
    ...(candidate.assessmentClaimId ? { assessmentClaimId: candidate.assessmentClaimId } : {}),
    conceptDescription: [misconceptionFocus ? `misconception: ${misconceptionFocus}` : '', conceptDescription]
      .filter(Boolean).join('; ') || null });
}

function assistantCopyAtTurn(session, turn) {
  let learnerTurn = 0;
  const matches = [];
  for (const entry of Array.isArray(session?.history) ? session.history : []) {
    if (entry?.role === 'user') {
      learnerTurn = Number.isInteger(entry.turn) ? entry.turn : learnerTurn + 1;
    } else if (entry?.role === 'assistant' && learnerTurn === turn) matches.push(entry.content);
  }
  return matches.length === 1 ? matches[0] : null;
}

function boundInstructionalSequence(cart, transformationId) {
  const contract = cart?.problem_contract;
  const transformations = contract?.transformations?.items;
  if (!Array.isArray(transformations)) return null;
  const official = transformations.filter(item => item?.origin === 'source_solution');
  const byId = new Map(official.map((item, index) => [item.id, { item, index }]));
  const observations = (contract.learning_objectives?.observations || []).filter(observation => {
    const ids = observation.support_transformation_ids ?? [observation.transformation_id];
    return Array.isArray(ids) && ids.includes(transformationId);
  });
  if (observations.length !== 1) return null;
  const observation = observations[0];
  const ids = observation.support_transformation_ids ?? [observation.transformation_id];
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
    || ids.at(-1) !== observation.transformation_id) return null;
  const bound = ids.map(id => byId.get(id));
  if (bound.some(item => !item) || bound.some((item, index) => index > 0
    && bound[index - 1].index >= item.index)) return null;
  const relationships = new Map((contract.mathematical_problem?.relationships || [])
    .map(item => [item.id, item]));
  if (bound.some(({ item }) => {
    const relation = relationships.get(item.relationship_id);
    return !relation || relation.origin !== 'source_solution';
  })) return null;
  if (bound.at(-1).item.relationship_id !== observation.relationship_id) return null;
  const anchorIndex = ids.indexOf(transformationId);
  return anchorIndex < 0 ? null : { ids, anchorIndex };
}

/**
 * Find the next source-ordered teaching entry after a committed, history-matched
 * transformation explanation. No math assessment or learner syntax is read.
 * `anchored` distinguishes an exhausted/guarded connected sequence from the
 * absence of an instructional cursor, for which the caller keeps bootstrap.
 */
export function selectConnectedInstructionalContinuation({ cart, session, locale = DEFAULT_LOCALE,
  turn, requestId, message, projectedPending, activeStepId = null, mathAssessment = null } = {}) {
  if (!cart?.problem_contract || projectedPending !== false
    || session?.questionThreads?.schema !== 'maestro.question-threads.v1') {
    return { anchored: false, candidate: null };
  }
  const catalog = cart.student_copy_catalog || [];
  const entries = new Map(catalog.map(entry => [entry.id, entry]));
  const events = session.analytics?.events || [];
  const contract = cart.problem_contract;
  const transformations = contract.transformations?.items || [];
  const official = transformations.filter(item => item?.origin === 'source_solution');
  const relationships = new Map((contract.mathematical_problem?.relationships || [])
    .map(item => [item.id, item]));
  const latestClaimByIdentity = new Map();
  for (const claim of mathAssessment?.turn === turn ? mathAssessment.claims || [] : []) {
    if (claim?.role !== 'adopted' || typeof claim.declaration_id !== 'string') continue;
    const identity = JSON.stringify([claim.declaration_id, claim.source_id || claim.canonical_source_id,
      claim.source_sha256, claim.relationship_source_reference]);
    const previous = latestClaimByIdentity.get(identity);
    if (!previous || Number(claim.raw_start) > Number(previous.raw_start)
      || (Number(claim.raw_start) === Number(previous.raw_start) && Number(claim.raw_end) > Number(previous.raw_end))) {
      latestClaimByIdentity.set(identity, claim);
    }
  }
  const currentClaims = !(mathAssessment?.observed_errors || []).length
    ? [...latestClaimByIdentity.values()].filter(claim => claim.provenance === 'independent'
      && claim.ownership === 'relationship' && claim.syntax === 'supported'
      && claim.assessment === 'validated') : [];
  const orderedOperation = currentClaims.map(claim => {
    const relationship = relationships.get(claim.declaration_id);
    if (!relationship || relationship.origin !== 'source_solution'
      || claim.relationship_input !== relationship.input
      || claim.relationship_source_reference !== relationship.source_reference) return null;
    const matching = official.map((item, index) => ({ item, index }))
      .filter(({ item }) => item.relationship_id === relationship.id);
    if (matching.length !== 1) return null;
    const { index } = matching[0];
    const next = official[index + 1];
    const nextRelationship = next && relationships.get(next.relationship_id);
    if (!next || !nextRelationship || nextRelationship.origin !== 'source_solution'
      || (relationship.role !== 'teaching_operation'
        && nextRelationship.role !== 'teaching_operation')) return null;
    return { next, index };
  }).filter(Boolean).sort((a, b) => a.index - b.index).at(-1);
  if (orderedOperation) {
    const item = orderedOperation.next;
    const sourceId = `problem_contract.transformations.items.${item.id}.teaching_support`;
    const entry = entries.get(sourceId);
    if (!entry || entry.role !== 'transformation_help') return { anchored: true, candidate: null };
    const context = { cart, session, locale, studentMessage: String(message || ''), activeStepId,
      deliveredSourceIds: new Set(events.filter(event => event?.type === 'teaching_support')
        .flatMap(event => [event.source_id, event.authored_source_id]).filter(Boolean)),
      deliveredAuthored: new Set((session.history || []).filter(historyItem => historyItem?.role === 'assistant')
        .map(historyItem => replyFingerprint(historyItem.content)).filter(Boolean)) };
    const result = [];
    addCandidate(result, new Set(), { id: sourceId, text: localized(entry.text, locale),
      conceptId: entry.concept_id, kind: entry.role }, context);
    return { anchored: true, candidate: result[0] || null };
  }
  const currentStage = session.pendingQuestionThreadConfirmation;
  const anchors = [];
  const isRealCopyAtTurn = (sourceId, sourceTurn, finalText, expectedHash = null) => {
    const copy = resolveStudentDeliveryCopy(cart, sourceId, locale);
    const historyText = assistantCopyAtTurn(session, sourceTurn);
    const hash = createHash('sha256').update(String(finalText || '')).digest('hex');
    if (!copy || copy.role !== 'transformation_help' || !historyText
      || historyText !== copy.text || finalText !== copy.text
      || (expectedHash && expectedHash !== hash)) return null;
    const event = events.find(item => item?.type === 'teaching_support'
      && Number(item.turn) === sourceTurn
      && (item.authored_source_id || item.source_id) === sourceId
      && (!item.final_text || item.final_text === copy.text)
      && (!item.content_sha256 || item.content_sha256 === hash));
    return event ? { copy, event } : null;
  };
  for (const thread of session.questionThreads.threads || []) {
    if (thread?.origin?.source_id !== 'learner.open_concern'
      || thread.origin.interpretation?.scope !== 'current_own') continue;
    for (const delivery of thread.deliveries || []) {
      const sourceId = delivery.authored_source_id;
      if (typeof sourceId !== 'string') continue;
      const stagedForDelivery = Boolean(currentStage
        && currentStage.thread_id === thread.thread_id
        && currentStage.turn === turn && currentStage.request_id === requestId
        && currentStage.message === message
        && currentStage.basis === 'explicit_learner_confirmation'
        && session.questionThreads.confirmation_target_thread_id === thread.thread_id
        && Number(delivery.turn) < turn);
      const confirmed = thread.confirmation?.basis === 'explicit_learner_confirmation'
        && thread.confirmation.delivery_turn === delivery.turn
        && thread.confirmation.turn > delivery.turn;
      if (!confirmed && !stagedForDelivery) continue;
      const resolved = isRealCopyAtTurn(sourceId, Number(delivery.turn), delivery.final_text,
        delivery.content_sha256);
      const matchingEvent = events.find(item => item?.type === 'teaching_support'
        && Number(item.turn) === Number(delivery.turn)
        && item.thread_id === thread.thread_id
        && item.authored_source_id === sourceId
        && item.content_sha256 === delivery.content_sha256
        && item.final_text === delivery.final_text);
      if (resolved && matchingEvent) anchors.push({ sourceId,
        transformationId: entries.get(sourceId)?.id?.match(/^problem_contract\.transformations\.items\.([^.]+)\.teaching_support$/u)?.[1],
        turn: Number(delivery.turn), copy: resolved.copy });
    }
  }
  for (const event of events) {
    if (event?.type !== 'teaching_support' || Number(event.turn) >= turn) continue;
    const sourceId = event.authored_source_id || event.source_id;
    const transformationId = entries.get(sourceId)?.id?.match(
      /^problem_contract\.transformations\.items\.([^.]+)\.teaching_support$/u)?.[1];
    if (!transformationId) continue;
    const resolved = isRealCopyAtTurn(sourceId, Number(event.turn),
      event.final_text || assistantCopyAtTurn(session, Number(event.turn)), event.content_sha256);
    if (resolved) anchors.push({ sourceId, transformationId, turn: Number(event.turn), copy: resolved.copy });
  }
  const latest = anchors.sort((a, b) => b.turn - a.turn)[0];
  if (!latest?.transformationId) return { anchored: false, candidate: null };
  const sequence = boundInstructionalSequence(cart, latest.transformationId);
  // A singleton observation has no connected continuation; preserve normal bootstrap.
  if (!sequence || sequence.anchorIndex >= sequence.ids.length - 1) return { anchored: false, candidate: null };

  const currentStep = sequence.ids[sequence.anchorIndex + 1];
  const sourceId = `problem_contract.transformations.items.${currentStep}.teaching_support`;
  const entry = entries.get(sourceId);
  if (!entry || entry.role !== 'transformation_help') return { anchored: true, candidate: null };
  const priorDelivery = events.some(event => event?.type === 'teaching_support'
    && Number(event.turn) < turn && (event.authored_source_id || event.source_id) === sourceId
    && isRealCopyAtTurn(sourceId, Number(event.turn), event.final_text
      || assistantCopyAtTurn(session, Number(event.turn)), event.content_sha256));
  if (priorDelivery) return { anchored: true, candidate: null };
  const context = { cart, session, locale, studentMessage: String(message || ''), activeStepId,
    deliveredSourceIds: new Set(events.filter(event => event?.type === 'teaching_support'
      && event.source_id).map(event => event.source_id)),
    deliveredAuthored: new Set((session.history || []).filter(item => item?.role === 'assistant')
      .map(item => replyFingerprint(item.content)).filter(Boolean)) };
  const result = [];
  addCandidate(result, new Set(), { id: sourceId, text: localized(entry.text, locale),
    conceptId: entry.concept_id, kind: entry.role }, context);
  return { anchored: true, candidate: result[0] || null };
}

/** A source-owned answer to the learner's present concern, before generic step
 * recovery. Authorship grants teaching access, never mastery credit; the same
 * math, disclosure and repeat guards still decide if it may be delivered. */
export function sourceGroundedConcernCandidate({ cart, session, activeStepId, numericMismatchOwnerId = null,
  studentMessage = '', locale = DEFAULT_LOCALE, mathAssessment = null } = {}) {
  const context = { cart, session, activeStepId, studentMessage, locale,
    deliveredSourceIds: new Set((session?.analytics?.events || [])
      .filter(event => event?.type === 'teaching_support' && event?.source_id)
      .map(event => event.source_id)),
    deliveredAuthored: new Set((session?.history || []).filter(entry => entry?.role === 'assistant')
      .map(entry => replyFingerprint(entry.content)).filter(Boolean)) };
  const candidates = [];
  const seen = new Set();
  const ownedError = mathAssessment?.claims?.find(claim => mathAssessment.observed_errors?.includes(claim.id)
    && claim.assessment === 'contradicted' && ['whole_result','relationship'].includes(claim.ownership)
    && claim.provenance === 'independent');
  if (ownedError) {
    const rendered = evaluatorCorrection(cart, studentMessage, session?.history || [], locale,
      mathAssessment.turn, ownedError.id);
    if (rendered) {
      const guard = evaluateTutorReply(rendered.text, { cart, activeStepId, session,
        studentMessage, locale, requireActiveQuestion: false });
      if (!guard.allow || isRepeatedTutorReply(session, rendered.text)
        || ineffectiveRepeatReason(session, rendered.text, {})) {
        return { id: null, text: rendered.text, conceptId: null,
          kind: 'evaluator_correction_rejected', evaluatorCorrectionClaimId: ownedError.id,
          assessmentClaimId: ownedError.id, mathAssessment, guard };
      }
      {
        return { id: null, text: rendered.text, conceptId: null,
          kind: 'observed_math_error_correction', evaluatorCorrectionClaimId: ownedError.id,
          assessmentClaimId: ownedError.id, mathAssessment };
      }
    }
  }
  // A wrong explicitly owned quantity takes priority over route opinions and
  // generic recovery. Correct from the cartridge only after the learner's
  // attempt; this never changes what counts as demonstrated evidence.
  for (const conceptId of cart?.concept_order || Object.keys(cart?.concepts || {})) {
    const concept = cart.concepts[conceptId];
    if (numericResultAssertionStatus(studentMessage, concept, locale) !== 'contradicted'
      && !(conceptId === numericMismatchOwnerId
        && findNumericMismatchFeedback(concept, studentMessage, locale, { cart, targetId: conceptId }))) continue;
    const correction = localized(concept.numeric_validation?.feedback_if_wrong, locale)
      || localized(concept.recovery_scaffold, locale);
    addCandidate(candidates, seen, {
      id: concept.numeric_validation?.feedback_if_wrong
        ? `concepts.${conceptId}.numeric_validation.feedback_if_wrong`
        : `concepts.${conceptId}.recovery_scaffold`,
      text: correction, conceptId, kind: 'numeric_correction',
    }, context);
    if (candidates.length) return candidates[0];
  }
  for (const conceptId of cart?.concept_order || Object.keys(cart?.concepts || {})) {
    const hit = tutorTeachesListedMisconception(studentMessage, cart, conceptId, locale);
    if (!hit) continue;
    const value = cart.concepts[conceptId]?.misconceptions?.[hit.key];
    addCandidate(candidates, seen, {
      id: `concepts.${conceptId}.misconceptions.${hit.key}`,
      text: localized(value, locale), conceptId, kind: 'misconception',
    }, context);
    if (candidates.length) return candidates[0];
  }
  // A cartridge may name mathematically wrong equalities. Match their two
  // sides by equivalence, then offer the existing authored correction; this
  // is teaching relevance, never evidence of mastery or a question-ID rule.
  for (const conceptId of cart?.concept_order || Object.keys(cart?.concepts || {})) {
    const concept = cart.concepts[conceptId];
    for (const key of matchedMisconceptionEquations(studentMessage, concept)) {
      addCandidate(candidates, seen, {
        id: `concepts.${conceptId}.misconceptions.${key}`,
        text: localized(concept.misconceptions[key], locale), conceptId, kind: 'misconception',
      }, context);
      if (candidates.length) return candidates[0];
    }
  }
  for (const conceptId of cart?.concept_order || Object.keys(cart?.concepts || {})) {
    const topic = matchedIdentityClarification(studentMessage, cart.concepts[conceptId]);
    if (!topic) continue;
    addCandidate(candidates, seen, {
      id: `conversation_anchors.clarification_responses.${topic}`,
      text: localized(cart.conversation_anchors.clarification_responses[topic], locale),
      conceptId, kind: 'concept_explanation',
    }, context);
    if (candidates.length) return candidates[0];
  }
  const provenance = numericProvenanceOwner(cart, studentMessage, locale);
  if (provenance) {
    addCandidate(candidates, seen, {
      id: `concepts.${provenance.conceptId}.formula_explanation`,
      text: provenance.explanation, conceptId: provenance.conceptId,
      kind: 'quantity_provenance',
    }, context);
    if (candidates.length) return candidates[0];
    // The result-bearing formula can be correctly blocked before the learner
    // earns it. Its declared prerequisites may still explain the relationship
    // without revealing the unearned numerical result.
    const visited = new Set();
    const queue = [...(cart.concepts[provenance.conceptId]?.depends_on || [])];
    while (queue.length) {
      const conceptId = queue.shift();
      if (visited.has(conceptId)) continue;
      visited.add(conceptId);
      const concept = cart.concepts[conceptId];
      const relation = localized(concept?.formula_explanation, locale);
      if (relation) {
        addCandidate(candidates, seen, {
          id: `concepts.${conceptId}.formula_explanation`,
          text: relation, conceptId, kind: 'quantity_provenance_prerequisite',
        }, context);
        if (candidates.length) return candidates[0];
      }
      queue.push(...(concept?.depends_on || []));
    }
  }
  const matchedClarifications = matchedAuthoredClarifications(cart, studentMessage, locale);
  const authoredComparison = matchedClarifications[0];
  if (authoredComparison) {
    addCandidate(candidates, seen, {
      id: `conversation_anchors.clarification_responses.${authoredComparison.topic}`,
      text: authoredComparison.explanation,
      conceptId: authoredComparison.conceptId || null, kind: 'clarification',
    }, context);
    if (candidates.length) return candidates[0] || null;
  }
  const route = authoredSolutionRouteSupport(cart, studentMessage, locale);
  if (route) {
    for (const [index, text] of [route.teaching_explanation, ...(route.teaching_followups || [])].entries()) {
      addCandidate(candidates, seen, {
        id: index === 0 ? `solution_routes.${route.route_id}.teaching_explanation`
          : `solution_routes.${route.route_id}.teaching_followups.${index - 1}`,
        text, conceptId: null, kind: 'alternative_route_teaching_explanation',
      }, context);
      if (candidates.length) return candidates[0];
    }
  }
  return candidates[0] || null;
}

/**
 * Build a bounded, guard-validated catalog of authored teaching text.
 * Existing concept explanations are eligible only through the same math and
 * disclosure checks as every other candidate; authorship never bypasses guards.
 */
export function buildAuthoredTeachingCatalog({
  cart,
  activeStepId,
  studentMessage = '',
  locale = DEFAULT_LOCALE,
  session = null,
  maxCandidates = DEFAULT_LIMIT,
  repeatContext = {},
  focusConcern = false,
  graphProgressedThisTurn = false,
  mathAssessment = null,
  declarationOwnedScope = false,
} = {}) {
  const context = { cart, activeStepId, studentMessage, locale, session, repeatContext };
  context.deliveredSourceIds = new Set((session?.analytics?.events || [])
    .filter(event => event?.type === 'teaching_support' && (event?.authored_source_id || event?.source_id))
    .map(event => event.authored_source_id || event.source_id));
  const deliveredAuthored = new Set((session?.history || [])
    .filter(entry => entry?.role === 'assistant')
    .map(entry => replyFingerprint(entry.content)).filter(Boolean));
  context.deliveredAuthored = deliveredAuthored;
  const candidates = [];
  const seen = new Set();
  if (declarationOwnedScope) {
    for (const entry of (cart?.student_copy_catalog || [])) {
      const text = localized(entry.text, locale);
      // A retained source declaration is still source authority, but an exact
      // already delivered reply cannot be selected as renewed help.
      if (context.deliveredSourceIds.has(entry.id)
        || deliveredAuthored.has(replyFingerprint(text))) continue;
      addCandidate(candidates, seen, { id: entry.id, text,
        conceptId: entry.concept_id, kind: entry.role }, context, { retainDeclaredKnowledge: true });
    }
    return candidates.sort((a, b) => Number(b.conceptId === activeStepId)
      - Number(a.conceptId === activeStepId) || a.id.localeCompare(b.id));
  }
  if (cart?.problem_contract) {
    for (const entry of (cart.student_copy_catalog || [])) {
      addCandidate(candidates, seen, { id: entry.id, text: localized(entry.text, locale),
        conceptId: entry.concept_id, kind: entry.role }, context, { retainDeclaredKnowledge: true });
    }
  }
  // Cartridge-declared learner questions are source authority independently
  // of graph position. Keep their identifiers and guards exactly like other
  // authored candidates; do not infer eligibility from graph proximity.
  for (const item of (Array.isArray(cart?.learner_questions?.items) ? cart.learner_questions.items : [])) {
    if (typeof item?.id !== 'string' || !item.id.trim()) continue;
    const text = localized(item.source_fact, locale);
    if (!text) continue;
    addCandidate(candidates, seen, {
      id: `learner_questions.items.${item.id}.source_fact`,
      text,
      conceptId: null,
      kind: 'declared_learner_question_source_fact',
    }, context);
  }
  for (const entry of boundSolutionPathEntries(cart, activeStepId, locale)) {
    addCandidate(candidates, seen, {
      id: entry.source_id, text: entry.text, conceptId: entry.concept_id, kind: 'bound_solution_path',
    }, context);
  }
  if (mathAssessment?.observed_errors?.length) {
    const owned = sourceGroundedConcernCandidate({ cart, session, activeStepId, studentMessage, locale, mathAssessment });
    if (owned?.kind === 'alternative_route_expression_mismatch') return [owned];
  }
  // A known wrong source-owned result must be corrected before teaching a
  // downstream calculation that would use it. UNKNOWN is deliberately not an error.
  const conflict = Object.entries(cart?.concepts || {}).find(([, node]) =>
    numericResultAssertionStatus(studentMessage, node, locale) === 'contradicted');
  if (conflict?.[1]?.recovery_scaffold) {
    addCandidate(candidates, seen, { id: `concepts.${conflict[0]}.recovery_scaffold`,
      text: localized(conflict[1].recovery_scaffold, locale), conceptId: conflict[0], kind: 'numeric_correction' }, context);
    // A separate open question owns this turn too. Keep the correction
    // available, but do not let a single quantity mismatch hide support for
    // the learner's explicit question.
    if (candidates.length && !focusConcern) return candidates;
  }
  // Mixed work-plus-question turns can express a concern without asserting a
  // misconception. Keep broad misconception candidates out of the explicit
  // concern route: a question mentioning division, for example, is not evidence
  // that the learner made a division error. Direct cartridge clarifications and
  // guarded natural tutoring remain available; actual misconception corrections
  // enter this route only when the learner's claim is independently detected.
  const workQuestionSupport = [];
  if (learnerAsksAboutMathematicalWork(studentMessage) && !focusConcern) {
    for (const [conceptId, concept] of Object.entries(cart?.concepts || {})) {
      for (const [misconceptionId, value] of Object.entries(concept?.misconceptions || {})) {
        addCandidate(workQuestionSupport, seen, {
          id: `concepts.${conceptId}.misconceptions.${misconceptionId}`,
          text: localized(value, locale), conceptId, kind: 'misconception',
        }, context);
      }
    }
  }
  const learnerAsksMethodChoice = learnerAsksMethodComparison(studentMessage);
  const learnerAsksRouteComparison = learnerRequestsRouteComparison(studentMessage, locale);
  const learnerAsksCheck = learnerAsksExpansionCheck(studentMessage);
  const learnerAsksConceptualQuestion = learnerAsksAboutMathematicalWork(studentMessage);
  // A verified assertion has already been consumed by the evidence owner.
  // Incidental quantity names in that assertion must not replace the next
  // authored task with a glossary definition. A separate question still owns
  // its teaching, even when the same turn also contains correct work.
  const verifiedWorkContinuation = graphProgressedThisTurn && !focusConcern
    && !learnerAsksConceptualQuestion && !studentMoveNeedsSupport(classifyStudentMove(studentMessage, locale));
  // A direct comparison between valid routes owns the turn. Incidental words such
  // as "sign errors" describe the comparison and must not select a narrower
  // clarification that ignores the learner's actual question.
  const directTopics = verifiedWorkContinuation ? new Set() : directAuthoredTopics(cart, studentMessage, locale);
  const anchors = cart?.conversation_anchors?.clarification_responses || {};
  for (const [topic, value] of Object.entries(anchors)) {
    if (!directTopics.has(topic)) continue;
    addCandidate(candidates, seen, {
      id: `conversation_anchors.clarification_responses.${topic}`,
      text: localized(value, locale), conceptId: value.concept_id || null, kind: 'clarification',
    }, context);
    if (Array.isArray(value?.variants)) {
      value.variants.forEach((variant, index) => addCandidate(candidates, seen, {
        id: `conversation_anchors.clarification_responses.${topic}.variants[${index}]`,
        text: localized(variant, locale), conceptId: value.concept_id || null, kind: 'clarification_variant',
      }, context));
    }
  }
  const directExplanations = candidates.filter(item => [...directTopics].some(topic => (
    item.id === `conversation_anchors.clarification_responses.${topic}`
    || item.id.startsWith(`conversation_anchors.clarification_responses.${topic}.variants[`)
  )));
  // A specific, explicitly matched cartridge relationship outranks a broad
  // route comparison inferred from the same multi-part message. Generic route
  // comparisons keep their existing owner when no precise trigger fits.
  if (focusConcern && directExplanations.length) {
    const focused = [...directExplanations].sort((a, b) => clarificationTriggerSpecificity(b, cart, studentMessage, locale)
      - clarificationTriggerSpecificity(a, cart, studentMessage, locale)
      || relevance(b, activeStepId, questionFocusText(studentMessage), cart, { prioritizeActiveStep: false })
        - relevance(a, activeStepId, questionFocusText(studentMessage), cart, { prioritizeActiveStep: false })
      || a.id.localeCompare(b.id));
    if (clarificationTriggerSpecificity(focused[0], cart, studentMessage, locale) > 0) {
      return focused.slice(0, 1);
    }
  }
  // A route-authored explanation may answer a method-comparison question. The
  // strategy overview is author planning context, not learner-facing teaching.
  if ((learnerAsksMethodChoice || learnerAsksCheck) && cart?.strategy_overview) {
    const priorRouteContext = solutionRouteTeachingContext(cart, session, '', locale);
    if (priorRouteContext?.teaching_explanation) addCandidate(candidates, seen, {
      id: `solution_routes.${priorRouteContext.route_id}.teaching_explanation`,
      text: priorRouteContext.teaching_explanation,
      conceptId: null,
      kind: 'alternative_route_teaching_explanation',
    }, context);
    const hasSupportedContradiction = Boolean(mathAssessment?.claims?.some(claim =>
      mathAssessment.observed_errors?.includes(claim.id) && claim.assessment === 'contradicted'
      && ['whole_result', 'relationship'].includes(claim.ownership)
      && claim.provenance === 'independent'));
    const strategyCandidates = hasSupportedContradiction ? candidates.filter(item => (
      item.kind === 'alternative_route_teaching_explanation'
    )) : [];
    if (strategyCandidates.length) return [...strategyCandidates, ...workQuestionSupport].slice(0, maxCandidates);
  }
  // When a learner repeats an unresolved route question, prefer the route's
  // intent-specific authored follow-up over asking the language model to
  // improvise a second answer from the active graph step. Source IDs remain
  // distinct, so deduplication blocks stale prose without hiding useful next
  // support. This contract applies to any cartridge-declared route follow-up.
  const hasSupportedContradiction = Boolean(mathAssessment?.claims?.some(claim =>
    mathAssessment.observed_errors?.includes(claim.id) && claim.assessment === 'contradicted'
    && ['whole_result', 'relationship'].includes(claim.ownership)
    && claim.provenance === 'independent'));
  if ((learnerAsksMethodChoice || learnerAsksRouteComparison) && hasSupportedContradiction) {
    const routeSupport = authoredSolutionRouteSupport(cart, studentMessage, locale);
    const route = routeSupport && cart.solution_routes.find(item => item.id === routeSupport.route_id);
    if (routeSupport?.teaching_followups?.length && route) {
      const selectedTexts = new Set(routeSupport.teaching_followups);
      for (const [index, followup] of (route.teaching_followups || []).entries()) {
        const text = localized(followup, locale);
        if (!text || !selectedTexts.has(text)) continue;
        addCandidate(candidates, seen, {
          id: `solution_routes.${route.id}.teaching_followups.${index}`,
          text,
          conceptId: null,
          kind: 'alternative_route_teaching_followup',
        }, context);
      }
      const followupCandidates = candidates.filter(item => item.kind === 'alternative_route_teaching_followup');
      if (followupCandidates.length) return followupCandidates.slice(0, maxCandidates);
    }
  }
  // Alternative-route teaching is eligible only after the shared route
  // verifier finds learner-owned evidence in the current message/history.
  const routeContext = solutionRouteTeachingContext(cart, session, studentMessage, locale, mathAssessment);
  const hasSupportedRouteContradiction = Boolean(mathAssessment?.claims?.some(claim =>
    mathAssessment.observed_errors?.includes(claim.id) && claim.assessment === 'contradicted'
    && ['whole_result', 'relationship'].includes(claim.ownership)
    && claim.provenance === 'independent'));
  if (learnerAsksMethodChoice && routeContext?.teaching_explanation && hasSupportedRouteContradiction) {
    addCandidate(candidates, seen, {
      id: `solution_routes.${routeContext.route_id}.teaching_explanation`,
      text: routeContext.teaching_explanation,
      conceptId: null,
      kind: 'alternative_route_teaching_explanation',
    }, context);
    const methodCandidates = candidates.filter(item => item.kind === 'alternative_route_teaching_explanation');
    if (methodCandidates.length) return methodCandidates;
  }
  if (routeContext?.next_required_form) {
    const routeBase = `solution_routes.${routeContext.route_id}`;
    addCandidate(candidates, seen, {
      id: `${routeBase}.teaching_prompt`, text: routeContext.teaching_prompt,
      conceptId: null, kind: 'alternative_route_teaching_prompt',
    }, context);
    addCandidate(candidates, seen, {
      id: `${routeBase}.teaching_explanation`, text: routeContext.teaching_explanation,
      conceptId: null, kind: 'alternative_route_teaching_explanation',
    }, context);
    const routeCandidates = candidates.filter(item => item.kind.startsWith('alternative_route_'));
    if (routeCandidates.length) return routeCandidates;
  }
  if (directExplanations.length) {
    if (focusConcern) {
      const focused = [...directExplanations].sort((a, b) => clarificationTriggerSpecificity(b, cart, studentMessage, locale)
        - clarificationTriggerSpecificity(a, cart, studentMessage, locale)
        || relevance(b, activeStepId, questionFocusText(studentMessage), cart, { prioritizeActiveStep: false })
          - relevance(a, activeStepId, questionFocusText(studentMessage), cart, { prioritizeActiveStep: false })
        || a.id.localeCompare(b.id));
      return focused.slice(0, 1);
    }
    return [...directExplanations, ...workQuestionSupport].slice(0, maxCandidates);
  }
  // Topic-name matching is a shortcut, not permission to hide useful teaching.
  // A misconception can be asserted confidently, without a help request.
  // The model selects relevance among guard-safe unused source explanations;
  // a coarse move class must not decide whether it may see them at all.
  // A verified declarative step is already the learner's current work. Do not
  // offer every unrelated glossary card merely because it is unused. Keep the
  // broad catalog for explicit help and independently detected errors; direct
  // topic matches above remain eligible on every turn.
  const supportRequested = /[?？]|(?<![\p{L}\p{N}])(?:help|hint|explain|confused|stuck|unsure|uncertain|not\s+sure|aide|indice|explique|confus|bloqu[ée]?|pas\s+sûr|pas\s+certain)(?![\p{L}\p{N}])/iu
    .test(studentMessage);
  const detectedError = graphProgressedThisTurn && !supportRequested
    && Object.keys(cart?.concepts || {}).some(conceptId =>
      tutorTeachesListedMisconception(studentMessage, cart, conceptId, locale));
  if (!focusConcern && (!graphProgressedThisTurn || supportRequested || detectedError)) {
    for (const [topic, value] of Object.entries(anchors)) {
      addCandidate(candidates, seen, {
        id: `conversation_anchors.clarification_responses.${topic}`,
        text: localized(value, locale), conceptId: value.concept_id || null, kind: 'clarification',
      }, context);
      for (const [index, variant] of (value?.variants || []).entries()) addCandidate(candidates, seen, {
        id: `conversation_anchors.clarification_responses.${topic}.variants[${index}]`,
        text: localized(variant, locale), conceptId: value.concept_id || null, kind: 'clarification_variant',
      }, context);
    }
  }
  for (const [conceptId, concept] of Object.entries(cart?.concepts || {})) {
    const detected = tutorTeachesListedMisconception(studentMessage, cart, conceptId, locale);
    if (conceptId === activeStepId && concept?.recovery_scaffold) addCandidate(candidates, seen, {
      id: `concepts.${conceptId}.recovery_scaffold`,
      text: localized(concept.recovery_scaffold, locale), conceptId, kind: 'recovery_scaffold',
    }, context);
    if (!verifiedWorkContinuation && conceptId === activeStepId && concept?.formula_explanation
      && !boundSolutionPathEntries(cart, conceptId, locale).length) addCandidate(candidates, seen, {
      id: `concepts.${conceptId}.formula_explanation`,
      text: localized(concept.formula_explanation, locale), conceptId, kind: 'concept_explanation',
    }, context);
    for (const [misconceptionId, value] of Object.entries(concept?.misconceptions || {})) {
      // Outside an open-concern turn, conceptual questions may use semantic
      // selection among authored explanations. During an explicit concern,
      // corrections require a separately detected learner claim; otherwise a
      // lexical association can mislabel a correct operation as an error.
      if (detected?.key !== misconceptionId && (!learnerAsksConceptualQuestion || focusConcern)) continue;
      addCandidate(candidates, seen, {
        id: `concepts.${conceptId}.misconceptions.${misconceptionId}`,
        text: localized(value, locale), conceptId, kind: 'misconception',
      }, context);
    }
  }
  candidates.push(...workQuestionSupport);
  const focusText = focusConcern ? questionFocusText(studentMessage) : studentMessage;
  candidates.sort((a, b) => relevance(b, activeStepId, focusText, cart,
    { prioritizeActiveStep: !focusConcern })
    - relevance(a, activeStepId, focusText, cart, { prioritizeActiveStep: !focusConcern })
    || a.id.localeCompare(b.id));
  return candidates.slice(0, Math.max(0, Number(maxCandidates) || DEFAULT_LIMIT));
}

/** Strictly parse the model's selector response; no prose or fabricated IDs. */
export function parseAuthoredTeachingSelection(output, catalog = []) {
  let parsed;
  try { parsed = JSON.parse(String(output ?? '')); } catch { return null; }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object'
    || Object.keys(parsed).length !== 1 || typeof parsed.selection_id !== 'string') return null;
  const candidate = catalog.find(item => item.id === parsed.selection_id);
  return candidate || null;
}

export const NO_RELEVANT_AUTHORED_SUPPORT_ID = '__no_relevant_authored_support__';

export const AUTHORED_TEACHING_SELECTION_GUIDANCE =
  'You choose the next helpful reply for a math student, not the next compulsory worksheet step. First identify every part of the student\'s latest message, including work plus a question. Match the exact question or mathematical relation to the candidate\'s concept focus; similar words or operations do not make two different quantities the same issue. If the learner asks an explicit question while also including a possibly wrong number, prefer support that answers the explicit question; do not let an incidental mismatch replace the requested explanation. Preserve correct work and valid alternative methods. A student may ask about a possible misconception without asserting it: choose its source explanation only when it directly answers the concern, and never claim the student made or understood an error. Do not repeat help already given. A missing current-turn verified claim does not mean there was no earlier work; use prior conversation and recorded progress as context, without treating progress as mastery or unverified work as correct. For vague help, anchor to the next pending active step in the current problem and booklet; do not choose recovery for a later step when no recorded progress supports it. If a source candidate answers an explicit question, preserve its relevance instead of replacing it with the active step. Prefer a direct conceptual explanation when the student asks why or what something means.';

export const AUTHORED_TEACHING_SELECTION_PROMPT = `${AUTHORED_TEACHING_SELECTION_GUIDANCE} If no candidate directly answers the latest concern, select the explicit no-relevant-support option so the tutor can respond naturally from the full context. Return strict JSON only: {"selection_id":"<catalog id>"}. Do not add fields or prose; never invent an id.`;

/** Build the complete selector prompt; learner/history context is supplied separately. */
export function authoredTeachingSelectionPrompt(catalog = [], locale = DEFAULT_LOCALE, currentState = {}, { includeOutputContract = true, finalRecovery = false } = {}) {
  const language = locale === 'fr' ? 'French' : 'English';
  const activeStep = String(currentState.activeStep || '').trim() || 'none';
  const problem = String(currentState.problem || '').trim() || 'not available';
  const booklet = [currentState.bookletPath, currentState.bookletLocator].filter(Boolean).join(' — ') || 'not available';
  const verifiedFacts = Array.isArray(currentState.verifiedFacts)
    ? currentState.verifiedFacts.map(value => String(value || '').trim()).filter(Boolean) : [];
  const recordedProgress = Array.isArray(currentState.recordedProgress)
    ? currentState.recordedProgress.map(value => String(value || '').trim()).filter(Boolean) : [];
  const stateContext = locale === 'fr' ? [
    'Contexte actuel vérifié :',
    `Problème : ${problem}`,
    `Source du livret : ${booklet}`,
    `Étape active encore à travailler : ${activeStep}`,
    `Énoncés mathématiques validés dans ce tour : ${verifiedFacts.length ? verifiedFacts.join('; ') : 'aucun'}`,
    `Progression antérieure enregistrée (sans crédit de maîtrise) : ${recordedProgress.length ? recordedProgress.join('; ') : 'aucune'}`,
  ].join('\n') : [
    'Current verified context:',
    `Problem: ${problem}`,
    `Booklet source: ${booklet}`,
    `Active pending step: ${activeStep}`,
    `Validated math claims in this turn: ${verifiedFacts.length ? verifiedFacts.join('; ') : 'none recorded this turn'}`,
    `Previously recorded progress (not mastery): ${recordedProgress.length ? recordedProgress.join('; ') : 'none recorded'}`,
  ].join('\n');
  const entries = (Array.isArray(catalog) ? catalog : []).map(item =>
    `${item.id} [kind=${item.kind || 'source teaching'}; concept=${item.conceptId || 'general'}; focus=${item.conceptDescription || 'general'}]: ${JSON.stringify(item.text)}`).join('\n');
  const guidance = finalRecovery
    ? `${AUTHORED_TEACHING_SELECTION_GUIDANCE} This is the final source-selection recovery: the no-relevant-support option leads to containment, not another natural teaching draft. An unspecified request for help can use an unused explanation or first-action scaffold for the current teaching context. The learner need not repeat its topic name. If a current or earlier explicit question supplies another referent, preserve that referent. Select no relevant support only when the eligible sources do not address that actual question.`
    : includeOutputContract ? AUTHORED_TEACHING_SELECTION_PROMPT : AUTHORED_TEACHING_SELECTION_GUIDANCE;
  return `${guidance}\n${stateContext}\nChoose only from this authored ${language} catalog:\n${entries}`;
}

/** Parse and return the exact catalog entry, throwing on any protocol violation. */
export function renderAuthoredTeachingSelection(content, catalog = []) {
  const selected = parseAuthoredTeachingSelection(content, catalog);
  if (!selected) throw new Error('invalid authored teaching selection');
  return selected;
}

/** Resolve a strict selection and return unchanged authored text plus guard metadata. */
export function selectAuthoredTeachingCandidate({ output, catalog, ...context } = {}) {
  const selected = parseAuthoredTeachingSelection(output, catalog || []);
  if (!selected) return { selected: null, allowed: false, reason: 'invalid_selection' };
  const guard = evaluateTutorReply(selected.text, { ...context, requireActiveQuestion: false });
  const repeated = context.session && (isRepeatedTutorReply(context.session, selected.text)
    || ineffectiveRepeatReason(context.session, selected.text, context.repeatContext || {}));
  if (!guard.allow) return { selected: null, allowed: false, reason: 'guard_rejected', guard, candidate: selected };
  if (repeated) return { selected: null, allowed: false, reason: 'repeated_authored_reply', repeatReason: repeated, candidate: selected };
  return { selected, allowed: true, text: selected.text, guard, selection_id: selected.id };
}
