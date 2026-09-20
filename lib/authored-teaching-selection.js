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
  const learnerAsksMethodChoice = learnerAsksMethodComparison(studentMessage);
  const learnerAsksCheck = learnerAsksExpansionCheck(studentMessage);
  // A direct comparison between valid routes owns the turn. Incidental words such
  // as "sign errors" describe the comparison and must not select a narrower
  // clarification that ignores the learner's actual question.
  const directTopics = new Set((learnerAsksMethodChoice || learnerAsksCheck) ? []
    : matchedAuthoredClarifications(cart, studentMessage, locale).map(item => item.topic));
  const anchors = cart?.conversation_anchors?.clarification_responses || {};
  if (/[?？]/u.test(studentMessage)) {
    const normalizedMessage = String(studentMessage).toLocaleLowerCase();
    const asksSquareMiddleTerm = /\b(?:why|where)\b[^?\n]{0,120}\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b|\b(?:middle\s+term|-?8x|-?12x|cross[- ]products?)\b[^?\n]{0,120}\b(?:come\s+from|there|appear|missing)\b/iu.test(normalizedMessage);
    if (asksSquareMiddleTerm && Object.hasOwn(anchors, 'square_binomial')) directTopics.add('square_binomial');
    // `matchedAuthoredClarifications` already requires the complete authored
    // topic phrase. Do not broaden multi-word topics to any one token: ordinary
    // filler such as “but like ...” must not select the `like_terms` lesson.
    // Known natural paraphrases that cannot name their topic verbatim stay
    // explicit and source-owned below.
    const asksSignCheck = /\b(?:signs?|negative\s+(?:times|multiplied\s+by)\s+negative|did\s+i\s+(?:handle|get|do).*sign|double-check.*(?:negative|sign)|signe|n[ée]gatif)\b/iu.test(normalizedMessage);
    if (!learnerAsksMethodChoice && !learnerAsksCheck && asksSignCheck && Object.hasOwn(anchors, 'sign_errors')) directTopics.add('sign_errors');
  }
  // Strategy overviews answer a method-comparison question; they are not generic
  // distractors on every turn. An explicit learner concern takes priority over
  // advancing the graph, so return the guarded source-owned comparison directly.
  if ((learnerAsksMethodChoice || learnerAsksCheck) && cart?.strategy_overview) {
    const priorRouteContext = solutionRouteTeachingContext(cart, session, '', locale);
    const methodText = priorRouteContext?.teaching_explanation || localized(cart.strategy_overview, locale);
    addCandidate(candidates, seen, {
      id: priorRouteContext
        ? `solution_routes.${priorRouteContext.route_id}.teaching_explanation`
        : 'strategy_overview',
      text: methodText,
      conceptId: null,
      kind: priorRouteContext ? 'alternative_route_teaching_explanation' : 'strategy_overview',
    }, context);
    const strategyCandidates = candidates.filter(item => (
      item.kind === 'strategy_overview' || item.kind === 'alternative_route_teaching_explanation'
    ));
    if (strategyCandidates.length) return strategyCandidates;
  }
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
  // Alternative-route teaching is eligible only after the shared route
  // verifier finds learner-owned evidence in the current message/history.
  const routeContext = solutionRouteTeachingContext(cart, session, studentMessage, locale);
  if (learnerAsksMethodChoice && routeContext?.teaching_explanation) {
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
  const directExplanations = candidates.filter(item => [...directTopics].some(topic =>
    item.id === `conversation_anchors.clarification_responses.${topic}`
    || item.id.startsWith(`conversation_anchors.clarification_responses.${topic}.variants[`)));
  if (directExplanations.length) return directExplanations;
  // Topic-name matching is a shortcut, not permission to hide useful teaching.
  // A misconception can be asserted confidently, without a help request.
  // The model selects relevance among guard-safe unused source explanations;
  // a coarse move class must not decide whether it may see them at all.
  {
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
