import { pick, DEFAULT_LOCALE } from './i18n.js';
import { evaluateTutorReply } from './tutor-math-guard.js';
import { isRepeatedTutorReply, ineffectiveRepeatReason, replyFingerprint } from './scaffold-escalation.js';
import { solutionRouteTeachingContext } from './solution-completion.js';
import { matchedAuthoredClarifications } from './tutor-prompt.js';
import { tutorTeachesListedMisconception } from './tutor-claim-guard.js';
import { numericResultAssertionStatus } from './numeric-result-evidence.js';

const DEFAULT_LIMIT = 24;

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

function words(value) {
  return new Set(String(value || '').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
}

function relevance(candidate, activeStepId, studentMessage) {
  const source = `${candidate.conceptId || ''} ${candidate.id || ''}`.toLowerCase();
  const sourceWords = words(source);
  let score = candidate.conceptId === activeStepId ? 1000 : 0;
  for (const word of words(studentMessage)) if (sourceWords.has(word)) score += 2;
  // Current-step recovery is the default tie-breaker; source path is stable.
  if (candidate.kind === 'recovery_scaffold' && candidate.conceptId === activeStepId) score += 20;
  return score;
}

function addCandidate(out, seen, candidate, context) {
  const text = String(candidate.text || '').trim();
  if (!text || seen.has(text)) return;
  if (context.deliveredAuthored?.has(replyFingerprint(text))) return;
  const guard = evaluateTutorReply(text, {
    cart: context.cart,
    activeStepId: context.activeStepId,
    session: context.session,
    studentMessage: context.studentMessage,
    locale: context.locale,
    requireActiveQuestion: false,
  });
  if (!guard.allow) return;
  if (context.session && (isRepeatedTutorReply(context.session, text)
    || ineffectiveRepeatReason(context.session, text, context.repeatContext || {}))) return;
  seen.add(text);
  out.push({ id: candidate.id, text, conceptId: candidate.conceptId || null, kind: candidate.kind });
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
} = {}) {
  const context = { cart, activeStepId, studentMessage, locale, session, repeatContext };
  const deliveredAuthored = new Set((session?.history || [])
    .filter(entry => entry?.role === 'assistant')
    .map(entry => replyFingerprint(entry.content)).filter(Boolean));
  context.deliveredAuthored = deliveredAuthored;
  const candidates = [];
  const seen = new Set();
  // A known wrong source-owned result must be corrected before teaching a
  // downstream calculation that would use it. UNKNOWN is deliberately not an error.
  const conflict = Object.entries(cart?.concepts || {}).find(([, node]) =>
    numericResultAssertionStatus(studentMessage, node, locale) === 'contradicted');
  if (conflict?.[1]?.recovery_scaffold) {
    addCandidate(candidates, seen, { id: `concepts.${conflict[0]}.recovery_scaffold`,
      text: localized(conflict[1].recovery_scaffold, locale), conceptId: conflict[0], kind: 'numeric_correction' }, context);
    if (candidates.length) return candidates;
  }
  const directTopics = new Set(matchedAuthoredClarifications(cart, studentMessage, locale).map(item => item.topic));
  const anchors = cart?.conversation_anchors?.clarification_responses || {};
  for (const [topic, value] of Object.entries(anchors)) {
    addCandidate(candidates, seen, {
      id: `conversation_anchors.clarification_responses.${topic}`,
      text: localized(value, locale), conceptId: value.concept_id || null, kind: 'clarification',
    }, context);
    if (directTopics.has(topic)
      && Array.isArray(value?.variants)) {
      value.variants.forEach((variant, index) => addCandidate(candidates, seen, {
        id: `conversation_anchors.clarification_responses.${topic}.variants[${index}]`,
        text: localized(variant, locale), conceptId: value.concept_id || null, kind: 'clarification_variant',
      }, context));
    }
  }
  // Alternative-route teaching is eligible only after the shared route
  // verifier finds learner-owned evidence in the current message/history.
  const routeContext = solutionRouteTeachingContext(cart, session, studentMessage, locale);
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
  const directExplanations = candidates.filter(item => [...directTopics].some(topic =>
    item.id === `conversation_anchors.clarification_responses.${topic}`
    || item.id.startsWith(`conversation_anchors.clarification_responses.${topic}.variants[`)));
  if (directExplanations.length) return directExplanations;
  for (const [conceptId, concept] of Object.entries(cart?.concepts || {})) {
    if (conceptId === activeStepId && concept?.recovery_scaffold) addCandidate(candidates, seen, {
      id: `concepts.${conceptId}.recovery_scaffold`,
      text: localized(concept.recovery_scaffold, locale), conceptId, kind: 'recovery_scaffold',
    }, context);
    if (conceptId === activeStepId && concept?.formula_explanation) addCandidate(candidates, seen, {
      id: `concepts.${conceptId}.formula_explanation`,
      text: localized(concept.formula_explanation, locale), conceptId, kind: 'concept_explanation',
    }, context);
    const detected = tutorTeachesListedMisconception(studentMessage, cart, conceptId, locale);
    for (const [misconceptionId, value] of Object.entries(concept?.misconceptions || {})) {
      if (detected?.key !== misconceptionId) continue;
      addCandidate(candidates, seen, {
        id: `concepts.${conceptId}.misconceptions.${misconceptionId}`,
        text: localized(value, locale), conceptId, kind: 'misconception',
      }, context);
    }
  }
  candidates.sort((a, b) => relevance(b, activeStepId, studentMessage) - relevance(a, activeStepId, studentMessage)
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

export const AUTHORED_TEACHING_SELECTION_PROMPT =
  'You choose the next helpful reply for a math student, not the next compulsory worksheet step. First identify the student\'s actual question or confusion in their latest message. Answer that concern before redirecting to calculations. Preserve correct work and valid alternative methods. Choose a misconception correction only when the student actually made that misconception: a catalog id describes a possible error, not a fact about this student. Do not repeat help already given. Prefer a direct conceptual explanation when the student asks why or what something means. Select exactly one catalog id. Return strict JSON only: {"selection_id":"<catalog id>"}. Do not add fields or prose; never invent an id.';

/** Build the complete selector prompt; learner/history context is supplied separately. */
export function authoredTeachingSelectionPrompt(catalog = [], locale = DEFAULT_LOCALE) {
  const language = locale === 'fr' ? 'French' : 'English';
  const entries = (Array.isArray(catalog) ? catalog : []).map(item =>
    `${item.id}: ${JSON.stringify(item.text)}`).join('\n');
  return `${AUTHORED_TEACHING_SELECTION_PROMPT} Choose only from this authored ${language} catalog:\n${entries}`;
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
