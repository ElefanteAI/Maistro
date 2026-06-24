/**
 * Phase 4 pre-LLM reply cascade — deterministic short-circuits before tutor call.
 */

export function selectPreLlmReply({
  cart,
  session,
  message,
  locale = 'en',
  studentMove = { class: 'productive' },
  flags = {},
  deps = {},
} = {}) {
  const {
    useAffectRouting = true,
    useOrchestrator = true,
    getNextBlockedConcept,
    buildQuitClose,
    buildDistressReply,
    buildEpistemicRepairReply,
    findVolumeConfusionReply,
    findBlockedNumericMismatchMatch,
    findBlockedMisconceptionMatch,
    findBlockedGuidedStepMatch,
    buildIdleAwareLocalFallback,
    recordEngagementInsight,
    recordMisconceptionInsight,
    recordScaffoldInsight,
    isPromptInjection,
    guardrailMessage,
  } = deps;

  if (!cart || !session || !message) return null;

  if (isPromptInjection?.(message) || studentMove.class === 'injection') {
    return {
      reply: guardrailMessage,
      mode: 'guardrail',
      pedagogy_source: 'engagement',
      coachedStepId: null,
      moveClass: 'injection',
      recordHistory: false,
    };
  }

  if (useAffectRouting) {
    if (studentMove.class === 'quit') {
      recordEngagementInsight?.(session);
      return {
        reply: buildQuitClose(locale),
        mode: 'engagement',
        pedagogy_source: 'engagement',
        coachedStepId: null,
        moveClass: 'quit',
      };
    }

    if (studentMove.class === 'distress') {
      flags.distressStreak = (flags.distressStreak || 0) + 1;
      recordEngagementInsight?.(session);
      return {
        reply: buildDistressReply(cart, locale),
        mode: 'engagement',
        pedagogy_source: 'engagement',
        coachedStepId: null,
        moveClass: 'distress',
      };
    }

    if (studentMove.class === 'epistemic_challenge') {
      flags.epistemicHold = true;
      const [activeId] = getNextBlockedConcept(cart, session);
      return {
        reply: buildEpistemicRepairReply(cart, session, activeId, locale),
        mode: 'local-fallback',
        pedagogy_source: 'cartridge',
        coachedStepId: activeId,
        moveClass: 'epistemic_challenge',
      };
    }
  }

  const volumeMatch = findVolumeConfusionReply?.(cart, session, message, locale);
  if (volumeMatch) {
    recordMisconceptionInsight?.(session, volumeMatch);
    return {
      reply: volumeMatch.reply,
      mode: 'misconception',
      pedagogy_source: 'misconception',
      coachedStepId: volumeMatch.conceptId,
    };
  }

  const numericMatch = findBlockedNumericMismatchMatch?.(cart, session, message, locale);
  if (numericMatch) {
    recordMisconceptionInsight?.(session, numericMatch);
    return {
      reply: numericMatch.reply,
      mode: 'misconception',
      pedagogy_source: 'misconception',
      coachedStepId: numericMatch.conceptId,
    };
  }

  const misconceptionMatch = findBlockedMisconceptionMatch?.(cart, session, message, locale);
  if (misconceptionMatch) {
    recordMisconceptionInsight?.(session, misconceptionMatch);
    return {
      reply: misconceptionMatch.reply,
      mode: 'misconception',
      pedagogy_source: 'misconception',
      coachedStepId: misconceptionMatch.conceptId,
    };
  }

  const guidedMatch = findBlockedGuidedStepMatch?.(cart, session, message, locale);
  if (guidedMatch) {
    recordScaffoldInsight?.(session, guidedMatch.conceptId, 1);
    return {
      reply: guidedMatch.reply,
      mode: 'local-fallback',
      pedagogy_source: 'cartridge',
      coachedStepId: guidedMatch.conceptId,
    };
  }

  if (useOrchestrator && studentMove.class === 'idle') {
    const [idleStepId] = getNextBlockedConcept(cart, session);
    const [targetAtStart] = getNextBlockedConcept(cart, session);
    const idleReply = buildIdleAwareLocalFallback(
      cart,
      session,
      message,
      locale,
      idleStepId || targetAtStart,
      false,
    );
    return {
      reply: idleReply,
      mode: 'local-fallback',
      pedagogy_source: 'cartridge',
      coachedStepId: idleStepId || targetAtStart,
      moveClass: 'idle',
    };
  }

  return null;
}