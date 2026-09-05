import { pickArray, DEFAULT_LOCALE } from './i18n.js';
import { keywordMatch } from './matching.js';
import {
  cascadeDownstreamImplicationsFromHistory,
  conceptHasEvidence,
  downstreamImplicationParentIds,
  isAnswerConceptId,
  studentMatchesFinalAnswer,
} from './concept-evidence.js';
import { isBareMisconceptionClaim, misconceptionPhraseMatches } from './misconception-triggers.js';
import { isShortcutEvidenceKeyword } from './evidence-hygiene.js';
import { shouldBlockGraphDelta } from './student-move-classifier.js';
import { recordConceptLitInsight } from './session-analytics.js';
import { directClarificationTopic } from './clarification-routing.js';

function ensurePendingConceptEvidence(session) {
  if (!session.pendingConceptEvidence || typeof session.pendingConceptEvidence !== 'object') {
    session.pendingConceptEvidence = {};
  }
  return session.pendingConceptEvidence;
}

function conceptHasMisconception(node, message, locale = DEFAULT_LOCALE) {
  const lowerMessage = String(message || '').toLowerCase();
  for (const [wrong, correction] of Object.entries(node?.misconceptions || {})) {
    if (misconceptionPhraseMatches(lowerMessage, wrong, correction, locale)) return true;
  }
  return false;
}

function conceptDependsOn(cart, conceptId, ancestorId, seen = new Set()) {
  if (conceptId === ancestorId) return true;
  if (seen.has(conceptId)) return false;
  seen.add(conceptId);
  const deps = cart.concepts?.[conceptId]?.depends_on || [];
  return deps.some(dep => conceptDependsOn(cart, dep, ancestorId, seen));
}

function evidenceKeywordsForConcept(node, locale = DEFAULT_LOCALE) {
  const localized = pickArray(node?.evidence_keywords, locale).value;
  const enList = pickArray(node?.evidence_keywords, 'en').value;
  return Array.from(new Set([...(localized || []), ...(enList || [])]));
}

function conceptHasNonShortcutEvidence(
  node,
  conceptId,
  message,
  locale = DEFAULT_LOCALE,
  cart = null,
  options = {},
) {
  if (cart && isAnswerConceptId(conceptId) && node?.requires_choice_letter !== true && studentMatchesFinalAnswer(cart, message, locale)) {
    return true;
  }

  if (!conceptHasEvidence(node, message, locale, {
    cart,
    conceptId,
    allowBareActiveNumeric: options.allowBareActiveNumeric === true,
  })) {
    return false;
  }

  const keywords = evidenceKeywordsForConcept(node, locale);
  const matchedKeywords = keywords.filter((kw) => keywordMatch(message, kw));
  if (!matchedKeywords.length) {
    return true;
  }

  return matchedKeywords.some((kw) => !isShortcutEvidenceKeyword(conceptId, kw, cart));
}

function lightConcept(session, id) {
  if (session.conceptStates[id] === 'LIT') return false;
  session.conceptStates[id] = 'LIT';
  session.litCount++;
  delete ensurePendingConceptEvidence(session)[id];
  if (session.blockedIdleStreaks) session.blockedIdleStreaks[id] = 0;
  recordConceptLitInsight(session, id);
  return true;
}

function unlockEligibleConcepts(session, cart) {
  let anyChanged = false;
  let cascaded = true;
  while (cascaded) {
    cascaded = false;
    for (const [id, node] of Object.entries(cart.concepts)) {
      if (session.conceptStates[id] !== 'UNLIT') continue;
      const deps = Array.isArray(node.depends_on) ? node.depends_on : [];
      const allDepsMet = deps.every(d => session.conceptStates[d] === 'LIT');
      if (allDepsMet) {
        session.conceptStates[id] = 'BLOCKED';
        cascaded = true;
        anyChanged = true;
      }
    }
  }
  return anyChanged;
}

function applyPendingConceptEvidence(session, cart, graphDelta) {
  const pending = ensurePendingConceptEvidence(session);
  let anyLit = false;
  let progress = true;
  while (progress) {
    progress = false;
    if (unlockEligibleConcepts(session, cart)) progress = true;
    for (const id of cart.concept_order || Object.keys(cart.concepts)) {
      if (session.conceptStates[id] !== 'BLOCKED' || !pending[id]) continue;
      const from = session.conceptStates[id];
      if (lightConcept(session, id)) {
        anyLit = true;
        progress = true;
        graphDelta.push({ concept_id: id, from, to: 'LIT', source: 'pending_evidence' });
      }
    }
  }
  return anyLit;
}

function applyConcreteEvidenceToOpeningGoal(session, cart, graphDelta) {
  const pending = ensurePendingConceptEvidence(session);
  let anyLit = false;
  for (const [id, node] of Object.entries(cart.concepts)) {
    const isOpeningGoal = id === 'understands_goal' && Array.isArray(node.depends_on) && node.depends_on.length === 0;
    if (!isOpeningGoal || session.conceptStates[id] !== 'BLOCKED') continue;
    const hasChildEvidence = Object.keys(pending).some(childId => (
      childId !== id && conceptDependsOn(cart, childId, id)
    ));
    if (hasChildEvidence) {
      const from = session.conceptStates[id];
      if (lightConcept(session, id)) {
        anyLit = true;
        graphDelta.push({ concept_id: id, from, to: 'LIT', source: 'opening_goal_cascade' });
      }
    }
  }
  return anyLit;
}

/**
 * Read-only proposal pass — never mutates session.
 */
export function proposeConceptDeltas(cart, session, message, locale = DEFAULT_LOCALE, flags = {}) {
  const proposals = [];
  const blockPositive = Boolean(flags.epistemicHold)
    || shouldBlockGraphDelta(flags.moveClass, flags, flags.message, flags.locale);
  const snapshot = { ...session.conceptStates };
  const skipDownstreamImplications = Boolean(flags.skipDownstreamImplications);

  if (!skipDownstreamImplications) for (const parentId of downstreamImplicationParentIds(cart, session, message, locale)) {
    if (snapshot[parentId] !== 'BLOCKED') continue;
    proposals.push({
      concept_id: parentId,
      from: snapshot[parentId],
      to: 'LIT',
      source: 'downstream_implication',
    });
  }

  for (const [id, node] of Object.entries(cart.concepts || {})) {
    if (snapshot[id] === 'LIT') continue;
    const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, message, locale);
    const hasEvidence = conceptHasNonShortcutEvidence(node, id, message, locale, cart, {
      allowBareActiveNumeric: id === flags.activeStepId,
    });
    if (!correctAnswerEvidence && conceptHasMisconception(node, message, locale)
      && (!hasEvidence || isBareMisconceptionClaim(node, message))) continue;
    if (!hasEvidence) continue;

    if (snapshot[id] === 'BLOCKED') {
      proposals.push({
        concept_id: id,
        from: snapshot[id],
        to: 'LIT',
        source: 'keyword',
      });
    } else if (snapshot[id] === 'UNLIT') {
      proposals.push({
        concept_id: id,
        from: snapshot[id],
        to: 'PENDING',
        source: 'keyword_deferred',
      });
    }
  }

  if (blockPositive) {
    return proposals.filter(p => p.to !== 'LIT');
  }
  return proposals;
}

export function resolveConflicts(proposals, { activeStepId, cart, message, locale = DEFAULT_LOCALE, judgments = null } = {}) {
  const resolved = [];
  const litIds = new Set();

  for (const proposal of proposals) {
    const id = proposal.concept_id;
    const node = cart.concepts?.[id];
    if (!node) continue;

    const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, message, locale);
    const hasEvidence = conceptHasNonShortcutEvidence(node, id, message, locale, cart);
    if (proposal.to === 'LIT' && activeStepId && id !== activeStepId && proposal.source !== 'downstream_implication') {
      continue;
    }
    if (proposal.to === 'LIT' && id === activeStepId && !correctAnswerEvidence && conceptHasMisconception(node, message, locale) && !hasEvidence) {
      continue;
    }

    if (proposal.to === 'LIT') {
      if (litIds.has(id)) continue;
      litIds.add(id);
      resolved.push(proposal);
      continue;
    }

    if (proposal.to === 'PENDING') {
      resolved.push(proposal);
    }
  }

  if (judgments) {
    for (const [id, judgment] of Object.entries(judgments)) {
      if (!judgment?.demonstrated || litIds.has(id)) continue;
      const node = cart.concepts?.[id];
      if (!node) continue;
      const from = proposals.find(p => p.concept_id === id)?.from;
      if (!from || from === 'LIT') continue;
      const correctAnswerEvidence = isAnswerConceptId(id) && studentMatchesFinalAnswer(cart, message, locale);
      if (!correctAnswerEvidence && conceptHasMisconception(node, message, locale)) continue;
      const requiresEvidence = node?.llm_judge_requires_evidence === true || id === 'cancels_common_factors';
      if (requiresEvidence && !conceptHasNonShortcutEvidence(node, id, message, locale, cart)) continue;
      litIds.add(id);
      resolved.push({ concept_id: id, from, to: 'LIT', source: 'llm_judge' });
    }
  }

  return resolved;
}

/**
 * Apply resolved proposals and return graph_delta audit trail.
 */
export function applyConceptDeltas(session, cart, proposals, locale = DEFAULT_LOCALE) {
  const graphDelta = [];
  let anyChanged = false;
  const pending = ensurePendingConceptEvidence(session);

  for (const proposal of proposals) {
    const { concept_id: id, from, to, source } = proposal;
    if (session.conceptStates[id] !== from) continue;

    if (to === 'PENDING' && session.conceptStates[id] === 'UNLIT') {
      pending[id] = true;
      anyChanged = true;
      graphDelta.push({ concept_id: id, from, to: 'PENDING', source });
      continue;
    }

    if (to === 'LIT' && session.conceptStates[id] === 'BLOCKED') {
      if (lightConcept(session, id)) {
        anyChanged = true;
        graphDelta.push({ concept_id: id, from, to: 'LIT', source });
      }
    } else if (to === 'LIT' && session.conceptStates[id] === 'UNLIT') {
      pending[id] = true;
      anyChanged = true;
      graphDelta.push({ concept_id: id, from, to: 'PENDING', source });
    }
  }

  if (applyConcreteEvidenceToOpeningGoal(session, cart, graphDelta)) anyChanged = true;
  if (applyPendingConceptEvidence(session, cart, graphDelta)) anyChanged = true;

  return { anyChanged, graphDelta };
}

function collectHistoryUserMessages(session) {
  const messages = [];
  for (const entry of session?.history || []) {
    if (entry?.role === 'user') {
      const content = String(entry.content || '').trim();
      if (content) messages.push(content);
    }
  }
  return messages;
}

function applyHistoryImplicationCascade(cart, session, historyMessages, locale, graphDelta) {
  let anyChanged = false;
  let progress = true;
  while (progress) {
    progress = false;
    if (unlockEligibleConcepts(session, cart)) progress = true;

    for (const parentId of cascadeDownstreamImplicationsFromHistory(
      cart,
      session,
      historyMessages,
      locale,
    )) {
      if (session.conceptStates[parentId] !== 'BLOCKED') continue;
      const from = session.conceptStates[parentId];
      if (lightConcept(session, parentId)) {
        anyChanged = true;
        progress = true;
        graphDelta.push({
          concept_id: parentId,
          from,
          to: 'LIT',
          source: 'downstream_implication',
        });
      }
    }

    if (applyPendingConceptEvidence(session, cart, graphDelta)) {
      anyChanged = true;
      progress = true;
    }
  }
  return anyChanged;
}

/**
 * Re-scan prior user turns so idle/stuck paths do not regress past completed work.
 */
export function reconcileHistoryEvidence(cart, session, locale = DEFAULT_LOCALE, options = {}) {
  const graphDelta = [];
  let anyChanged = false;
  const { activeStepId = null, judgments = null } = options;
  const historyMessages = collectHistoryUserMessages(session)
    .filter(message => !directClarificationTopic(cart, message, locale));

  for (const historyMessage of historyMessages) {
    const [activeId] = activeStepId
      ? [activeStepId]
      : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
    const proposals = proposeConceptDeltas(cart, session, historyMessage, locale, {
      moveClass: 'productive',
      message: historyMessage,
      locale,
      skipDownstreamImplications: true,
      activeStepId: activeId,
    });
    const resolved = resolveConflicts(proposals, {
      activeStepId: activeId,
      cart,
      message: historyMessage,
      locale,
      judgments,
    });
    const result = applyConceptDeltas(session, cart, resolved, locale);
    anyChanged = anyChanged || result.anyChanged;
    graphDelta.push(...(result.graphDelta || []));
  }

  if (applyHistoryImplicationCascade(cart, session, historyMessages, locale, graphDelta)) {
    anyChanged = true;
  }

  return { anyChanged, graphDelta };
}

/**
 * Single advancement entry — replaces scattered advanceConcepts calls on orchestrator path.
 */
export function applyOrchestratorAdvancement({
  cart,
  session,
  message,
  locale = DEFAULT_LOCALE,
  studentMove = { class: 'productive' },
  flags = {},
  activeStepId = null,
  judgments = null,
} = {}) {
  const orchFlags = flags;

  if (orchFlags.epistemicHold) {
    const stepId = activeStepId
      || Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0];
    const node = stepId ? cart.concepts?.[stepId] : null;
    const productivePick = studentMove.class === 'productive' || studentMove.class === 'answer_pick';
    if (productivePick && stepId && node && conceptHasNonShortcutEvidence(node, stepId, message, locale, cart)) {
      orchFlags.epistemicHold = false;
    } else {
      return { anyChanged: false, graphDelta: [] };
    }
  }

  const historyResult = reconcileHistoryEvidence(cart, session, locale, { activeStepId, judgments });

  let evidenceOverridesBlockedMove = false;
  if (shouldBlockGraphDelta(studentMove.class, orchFlags, message, locale)) {
    if (['quit', 'injection', 'epistemic_challenge'].includes(studentMove.class)) {
      return historyResult;
    }
    const [activeId] = activeStepId
      ? [activeStepId]
      : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
    const node = activeId ? cart.concepts?.[activeId] : null;
    const hasActiveEvidence = activeId && node
      ? conceptHasEvidence(node, message, locale, { cart, conceptId: activeId })
      : false;
    if (!hasActiveEvidence) return historyResult;
    evidenceOverridesBlockedMove = true;
  }

  const moveFlags = {
    ...orchFlags,
    moveClass: evidenceOverridesBlockedMove ? 'productive' : studentMove.class,
    message,
    locale,
    activeStepId,
  };
  const proposals = proposeConceptDeltas(cart, session, message, locale, moveFlags);
  const [activeId] = activeStepId
    ? [activeStepId]
    : [Object.entries(session.conceptStates || {}).find(([, s]) => s === 'BLOCKED')?.[0]];
  const resolved = resolveConflicts(proposals, {
    activeStepId: activeId,
    cart,
    message,
    locale,
    judgments,
  });

  if (process.env.MAESTRO_EVAL_SHADOW === 'on') {
    console.debug('[MAESTRO_EVAL_SHADOW] propose', proposals.length, 'resolved', resolved.length);
  }

  const currentResult = applyConceptDeltas(session, cart, resolved, locale);
  return {
    anyChanged: historyResult.anyChanged || currentResult.anyChanged,
    graphDelta: [...historyResult.graphDelta, ...currentResult.graphDelta],
  };
}
