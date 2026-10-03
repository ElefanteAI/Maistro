/**
 * Phase 4 pre-LLM reply cascade — deterministic short-circuits before tutor call.
 */

export function selectPreLlmReply({
  cart,
  session,
  message,
  locale = 'en',
  studentMove = { class: 'productive' },
  openConcernOwnsTurn = false,
  flags = {},
  deps = {},
} = {}) {
  const {
    useAffectRouting = true,
    useOrchestrator = true,
    getNextBlockedConcept,
    buildQuitClose,
    buildDistressReply,
    buildDistressScaffoldReply,
    buildEpistemicRepairReply,
    findVolumeConfusionReply,
    findBlockedNumericMismatchMatch,
    findBlockedMisconceptionMatch,
    findBlockedGuidedStepMatch,
    buildIdleAwareLocalFallback,
    recordEngagementInsight,
    recordMisconceptionInsight,
    recordScaffoldInsight,
    findDirectClarificationReply,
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

  // A learner's open question owns the teaching turn. Preserve explicit exits,
  // but do not let a keyword-matched topic definition or active-step scaffold
  // answer something adjacent instead of the actual concern.
  if (openConcernOwnsTurn) {
    if (useAffectRouting && studentMove.class === 'quit') {
      recordEngagementInsight?.(session);
      return {
        reply: buildQuitClose(locale),
        mode: 'engagement',
        pedagogy_source: 'engagement',
        coachedStepId: null,
        moveClass: 'quit',
      };
    }
    return null;
  }

  const clarification = findDirectClarificationReply?.(cart, message, locale, {
    frustrated: studentMove.class === 'distress'
      || Boolean(studentMove.meta?.frustrated)
      || Boolean(studentMove.meta?.profanity),
  });
  if (clarification) {
    const [activeId] = getNextBlockedConcept(cart, session);
    return {
      reply: clarification.reply,
      mode: 'clarification',
      pedagogy_source: 'clarification',
      coachedStepId: activeId,
      moveClass: 'clarification',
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

    if (studentMove.class === 'epistemic_challenge') {
      flags.epistemicHold = true;
      const [activeId] = getNextBlockedConcept(cart, session);
      return {
        reply: buildEpistemicRepairReply(cart, session, activeId, locale, {
          profanity: Boolean(studentMove.meta?.profanity),
          frustrated: Boolean(studentMove.meta?.frustrated),
        }),
        mode: 'local-fallback',
        pedagogy_source: 'affect',
        coachedStepId: activeId,
        moveClass: 'epistemic_challenge',
      };
    }

    if (studentMove.class === 'distress' && !studentMove.meta?.repetition_complaint) {
      recordEngagementInsight?.(session);
      const [activeId] = getNextBlockedConcept(cart, session);
      const distressStreak = Number(flags.distressStreak) || 0;
      const escalated = distressStreak >= 2;
      return {
        reply: buildDistressScaffoldReply(cart, activeId, locale, { distressStreak }),
        mode: escalated ? 'engagement' : 'local-fallback',
        pedagogy_source: escalated ? 'engagement' : 'affect',
        coachedStepId: activeId,
        moveClass: 'distress',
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

  return null;
}
