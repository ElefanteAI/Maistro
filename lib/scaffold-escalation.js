import { normalizeUnicode } from './matching.js';
import { llmPrimaryIdleRouting } from './llm-primary-policy.js';
import { resolveTutorProfile } from './tutor-profile.js';

export function replyFingerprint(text) {
  return normalizeUnicode(String(text || '').toLowerCase())
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

export function tutorQuestionFingerprints(text) {
  const questions = String(text || '').match(/[^.!?。！？]*[?？]/gu) || [];
  return [...new Set(questions.map(question => normalizeUnicode(question.toLowerCase())
    .replace(/[^\p{L}\p{N}+\-÷/= ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim())
    .filter(question => question.length >= 18))];
}

export function lastAssistantReply(session) {
  const history = session?.history;
  if (!Array.isArray(history)) return '';
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.role === 'assistant') {
      return String(history[i].content || '').trim();
    }
  }
  return '';
}

export function isRepeatedTutorReply(session, reply) {
  const last = lastAssistantReply(session);
  const next = String(reply || '').trim();
  if (!last || !next) return false;
  return replyFingerprint(last) === replyFingerprint(next);
}

/** Count prior assistant turns with the same reply fingerprint. */
export function countTutorReplyFingerprint(session, reply) {
  const fp = replyFingerprint(reply);
  if (!fp) return 0;
  let count = 0;
  for (const entry of session?.history || []) {
    if (entry?.role === 'assistant' && replyFingerprint(entry.content) === fp) count += 1;
  }
  return count;
}

/** True when emitting reply would reach the idle-loop repeat limit (3+ identical). */
export function wouldExceedTutorReplyRepeatLimit(session, reply, limit = 2) {
  if (countTutorReplyFingerprint(session, reply) >= limit) return true;
  const requested = tutorQuestionFingerprints(reply);
  if (!requested.length) return false;
  return requested.some(question => {
    let count = 0;
    for (const entry of session?.history || []) {
      if (entry?.role !== 'assistant') continue;
      if (tutorQuestionFingerprints(entry.content).includes(question)) count += 1;
    }
    return count >= Math.max(1, limit - 1);
  });
}

export function idleStreakForStep(session, conceptId) {
  if (!conceptId) return 0;
  return Number(session?.blockedIdleStreaks?.[conceptId]) || 0;
}

export function graphStallForStep(session, conceptId) {
  if (!conceptId) return 0;
  return Number(session?.graphStallCounts?.[conceptId]) || 0;
}

/** Count consecutive no-advancement turns even when the student move looks productive. */
export function recordGraphStall(session, conceptId, progressed) {
  if (!conceptId) return 0;
  if (!session.graphStallCounts) session.graphStallCounts = {};
  if (progressed) {
    session.graphStallCounts = {};
    return 0;
  }
  session.graphStallCounts[conceptId] = graphStallForStep(session, conceptId) + 1;
  return session.graphStallCounts[conceptId];
}

export function stuckCountForStep(session, conceptId) {
  if (!conceptId) return 0;
  return Number(session?.stuckCounts?.[conceptId]) || 0;
}

export function recordIdleMessageRepeat(session, conceptId, message) {
  if (!conceptId) return 0;
  if (!session.noProgressRepeats) session.noProgressRepeats = {};
  const fingerprint = replyFingerprint(message);
  if (!fingerprint) return 0;
  const state = session.noProgressRepeats[conceptId] || { last: '', count: 0 };
  if (fingerprint === state.last) state.count += 1;
  else {
    state.last = fingerprint;
    state.count = 1;
  }
  session.noProgressRepeats[conceptId] = state;
  return state.count;
}

export function idleMessageRepeatCount(session, conceptId, message) {
  const fingerprint = replyFingerprint(message);
  const state = session?.noProgressRepeats?.[conceptId];
  if (!fingerprint || !state || state.last !== fingerprint) return 0;
  return state.count;
}

export function shouldEscalateIdleToLLM(session, conceptId, message = '') {
  if (!session || !conceptId) return false;
  // Streak is read before recordBlockedIdleTurn — >=2 means 3rd scaffold attempt on this step.
  if (idleStreakForStep(session, conceptId) >= 2) return true;
  if (stuckCountForStep(session, conceptId) >= 3) return true;
  if (idleMessageRepeatCount(session, conceptId, message) >= 3) return true;
  return false;
}

export function idleRouteLLMEnabled(req, session = null, conceptId = null, message = '') {
  const env = process.env.MAESTRO_IDLE_ROUTE_LLM;
  if (env === 'true') return true;
  if (env === 'false') return false;

  const primaryIdle = llmPrimaryIdleRouting(req);
  if (primaryIdle !== null) return primaryIdle;

  if (resolveTutorProfile(req) === 'production') {
    return shouldEscalateIdleToLLM(session, conceptId, message);
  }
  return true;
}

export function idleScaffoldTier(session, conceptId, scaffoldTier = 0) {
  const streak = idleStreakForStep(session, conceptId);
  const stuck = stuckCountForStep(session, conceptId);
  const combined = Math.max(streak, stuck, Number(scaffoldTier) || 0);
  if (combined >= 3) return 3;
  if (combined >= 2) return 2;
  if (combined >= 1) return 1;
  return 0;
}
