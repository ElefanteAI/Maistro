/** Shared live-session metrics — keep in sync with student-engine/evaluator.js thresholds. */

export const POSITIVE_ACKNOWLEDGEMENT_RE = /(?:^|(?<=[^A-Za-z0-9À-ÿ]))(exactly|perfect(?!\s+squares?\b)|correctly(?!\s+checked\b)|correct(?!\s+[A-Za-z0-9])|spot on|excellent work|great work|nice work|well done|you got|you found|that's right|that is right|you're right|you are right|exactement|parfait(?:e)?(?!\s+carr[ée]s?\b)|correctement|correcte?(?!\s+[A-Za-z0-9À-ÿ])|excellent(?:e)?|tr[èe]s bien|bon travail|bien jou[ée]|bien not[ée]|c['’]est (?:juste|correct|bien not[ée])|tu as raison)(?=$|[^A-Za-z0-9À-ÿ])/i;

export const IDLE_RATIO_PASS = 0.30;
export const IDLE_RATIO_REVIEW = 0.40;
export const MAX_IDLE_STREAK_PASS = 3;
export const CONCEPTS_PER_TURN_PASS = 0.40;
export const TUTOR_QUESTION_RATIO_PASS = 0.45;

const PRAISE_FALSE_POSITIVE_RE = /\bperfect\s+square\b|\*\*perfect square\*\*/gi;

export function turnHasCognitiveProgress(turn, conceptsAdvanced = null) {
  const advanced = conceptsAdvanced === null
    ? Number(turn?.concepts_advanced || 0)
    : Number(conceptsAdvanced || 0);
  return advanced > 0 || turn?.coherence?.cognitive_progress === true;
}

/** Productive reasoning is cognitive progress even before a whole concept lights. */
export function cognitiveProgressForMove(moveClass, attemptLevel = 'none', conceptsAdvanced = 0) {
  return Number(conceptsAdvanced || 0) > 0
    || ['partial', 'complete'].includes(attemptLevel)
    || moveClass === 'productive';
}

export function turnSupportsAcknowledgement(turn, conceptsAdvanced = null) {
  const advanced = conceptsAdvanced === null
    ? Number(turn?.concepts_advanced || 0)
    : Number(conceptsAdvanced || 0);
  return advanced > 0 || turn?.coherence?.acknowledgement_supported === true;
}

export function isDesyncReply(reply, conceptDelta, allLit, cognitiveProgress = false) {
  if (allLit) return false;
  if ((Number(conceptDelta) || 0) > 0) return false;
  if (cognitiveProgress) return false;
  const stripped = String(reply || '').replace(PRAISE_FALSE_POSITIVE_RE, '');
  return POSITIVE_ACKNOWLEDGEMENT_RE.test(stripped);
}

/** Strip false progress praise when the graph did not advance this turn. */
export function neutralizeDesyncPraise(reply, conceptDelta, allLit, cognitiveProgress = false) {
  let text = String(reply || '');
  if (allLit || (Number(conceptDelta) || 0) > 0 || !isDesyncReply(text, conceptDelta, allLit, cognitiveProgress)) {
    return text;
  }
  const questionIndex = text.indexOf('?');
  if (questionIndex >= 0) {
    const prefix = text.slice(0, questionIndex);
    const lastBoundary = Math.max(prefix.lastIndexOf('.'), prefix.lastIndexOf('!'));
    if (lastBoundary >= 0) {
      const questionClause = text.slice(lastBoundary + 1).trim();
      if (questionClause.includes('?')) text = questionClause;
    }
  }
  const stripped = text
    .replace(/^[^.!?]*\b(?:correct(?:ly)?|exactly|perfect(?:ly)?|spot on|excellent work|great work|nice work|well done|you(?:'ve| have) (?:correctly |got |found )|that(?:'s| is) right|you(?:'re| are) right)\b[^.!?]*[.!]\s*/i, '')
    .replace(/^[^\n?]*\b(?:correct(?:ly)?|exactly|perfect(?:ly)?|spot on|excellent work|great work|nice work|well done|you(?:'ve| have) (?:correctly |got |found )|that(?:'s| is) right|you(?:'re| are) right)\b[^\n?]*\n+/gi, '')
    .replace(/^[^.!?]*\b(?:exactement|parfait(?:e)?|correctement|correcte?|excellent(?:e)?|tr[èe]s bien|bon travail|bien jou[ée]|bien not[ée]|c['’]est (?:juste|correct|bien not[ée])|tu as raison)\b[^.!?]*[.!]\s*/i, '')
    .replace(/^[^\n?]*\b(?:exactement|parfait(?:e)?|correctement|correcte?|excellent(?:e)?|tr[èe]s bien|bon travail|bien jou[ée]|bien not[ée]|c['’]est (?:juste|correct|bien not[ée])|tu as raison)\b[^\n?]*\n+/gi, '');
  return stripped.trim() || text;
}

export function tutorReplyHasQuestion(reply) {
  return String(reply || '').includes('?');
}

export function idleRatioStatus(idleRatio) {
  const ratio = Number(idleRatio) || 0;
  if (ratio < IDLE_RATIO_PASS) return 'pass';
  if (ratio <= IDLE_RATIO_REVIEW) return 'review';
  return 'warn';
}

export function maxIdleStreakStatus(maxStreak) {
  const streak = Number(maxStreak) || 0;
  return streak < MAX_IDLE_STREAK_PASS ? 'pass' : 'warn';
}

export function computeConceptsPerTurn(litCount, turns) {
  const t = Number(turns) || 0;
  const lit = Number(litCount) || 0;
  if (!t) return null;
  return Number((lit / t).toFixed(3));
}

export function computeTutorQuestionRatio(questionTurns, tutorTurns) {
  const total = Number(tutorTurns) || 0;
  if (!total) return null;
  return Number(((Number(questionTurns) || 0) / total).toFixed(3));
}
