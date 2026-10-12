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

/**
 * Question text reduced to its asked-about content, so that conversational
 * scaffolding around an identical ask cannot make it look new.
 *
 * "Which side is opposite angle A?" and
 * "Let us try once more: which side is opposite angle A?" are the same ask; the
 * raw fingerprints differ only by lead-in words. Dropping discourse filler and
 * sorting the remaining content words makes the comparison robust to reordering
 * and re-framing while still separating genuinely different asks (side A vs
 * side B differ on the token `a`/`b`).
 */
function askSignature(question) {
  const words = (normalizeUnicode(String(question || '').toLowerCase())
    .replace(/[^\p{L}\p{N}+\-÷/= ]/gu, ' ')
    .match(/[\p{L}\p{N}+\-÷/=]+/gu) || [])
    .filter(word => !ASK_FILLER.has(word));
  return [...new Set(words)].sort().join(' ');
}

/** Conversational words that never change what is being asked. */
const ASK_FILLER = new Set([
  // Deliberately excludes single letters (a, b, c, d, x, y): in this domain they
  // are the names of sides, angles and variables, so dropping them would make
  // "which side is opposite angle A?" and "...angle B?" look like the same ask.
  'let', 'lets', 'us', 'we', 'you', 'your', 'me', 'my', 'the', 'an',
  'is', 'are', 'do', 'does', 'did', 'can', 'could', 'would', 'will', 'shall',
  'should', 'try', 'once', 'more', 'again', 'now', 'so', 'then', 'ok', 'okay',
  'please', 'sorry', 'apologize', 'apologies', 'repetition', 'rephrase',
  'reformulate', 'about', 'this', 'that', 'here', 'there', 'and', 'but', 'or',
  'of', 'in', 'on', 'to', 'for', 'with', 'from', 'it', 'its', 'be', 'been',
  'tell', 'say', 'think', 'know', 'remember', 'recall', 'focus', 'together',
  'essayons', 'reprenons', 'encore', 'une', 'fois', 'les', 'de',
  'du', 'des', 'est', 'ce', 'que', 'quel', 'quelle', 'tu', 'nous',
  'reformule', 'pardon', 'maintenant', 'donc', 'alors',
]);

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

/** Explicit request to hear the same explanation again: legitimate repetition. */
export function messageRequestsRecap(message) {
  const raw = String(message || '');
  return /(?:\b(?:say|explain|tell)\s+(?:that|it|this)\s+(?:again|once more)|could you repeat|can you repeat|repeat (?:that|it)|again please|r[ée]p[èe]te|dis[- ]le encore|explique encore)\b/i.test(raw);
}

/**
 * Assistant replies belonging to the CURRENT unresolved teaching task: those delivered
 * after the most recent evidence of progress. Progress restarts the task, so the same ask
 * before it is not a repeat of the ask after it. With no progress evidence, all recent
 * replies remain in scope; progress on the current unrecorded learner turn starts an empty scope.
 */
function assistantRepliesForCurrentTask(session, limit = 4) {
  const history = Array.isArray(session?.history) ? session.history : [];
  const assistantIndexes = [];
  history.forEach((entry, index) => {
    if (entry && entry.role === 'assistant') assistantIndexes.push(index);
  });
  if (!assistantIndexes.length) return [];
  const recent = assistantIndexes.slice(-limit);
  const events = Array.isArray(session?.analytics?.events) ? session.analytics.events : [];
  const lastProgressTurn = events
    .filter(event => event && event.type === 'concept_lit' && Number.isFinite(Number(event.turn)))
    .reduce((max, event) => Math.max(max, Number(event.turn)), 0);
  if (lastProgressTurn <= 0) return recent.map(index => String(history[index].content || ''));

  // Insight turn numbers count learner turns. Count only the canonical `user` history
  // entries: treating arbitrary non-assistant metadata as a learner turn moves the boundary.
  let learnerTurns = 0;
  let progressIndex = -1;
  history.forEach((entry, index) => {
    if (entry?.role === 'user') {
      learnerTurns += 1;
      if (learnerTurns === lastProgressTurn) progressIndex = index;
    }
  });

  // A concept_lit event can belong to the current learner turn before that turn is appended
  // to history. In that state there is deliberately no prior tutor reply for the new task.
  // Falling back to the last pre-progress reply crosses the task boundary and can reject a
  // valid first response on the newly unlocked step.
  if (progressIndex < 0) return [];
  return recent
    .filter(index => index > progressIndex)
    .map(index => String(history[index].content || ''));
}

/** Recent assistant replies remain relevant while the same student question is open. */
function recentAssistantReplies(session, limit = 4) {
  const history = Array.isArray(session?.history) ? session.history : [];
  return history.filter(entry => entry?.role === 'assistant')
    .slice(-limit)
    .map(entry => String(entry.content || ''));
}

export function isRepeatedTutorReply(session, reply) {
  const next = String(reply || '').trim();
  if (!next) return false;
  return assistantRepliesForCurrentTask(session)
    .some(previous => previous && replyFingerprint(previous) === replyFingerprint(next));
}

/**
 * The ineffective-request core of a tutor turn: what it actually ASKS the
 * learner to do, with framing removed.
 *
 * `replyFingerprint` compares a 240-character prefix, so prepending one new
 * sentence ("I apologize for the repetition. …") changes the fingerprint while
 * the request underneath is identical. That is the acceptance loophole: the
 * verbatim check passes and the learner receives no new help.
 *
 * This keeps only the interrogative content and normalizes it aggressively, so
 * a reworded lead-in cannot disguise the same ask.
 */
export function tutorRequestCore(text) {
  const questions = tutorQuestionFingerprints(text);
  if (questions.length) {
    // Order-insensitive and framing-insensitive: asking the same thing behind a
    // different lead-in, or the same pair in the other order, is still the same ask.
    return [...new Set(questions.map(askSignature))].sort().join(' | ');
  }
  // No question at all (a pure explanation). Use the content words so that a
  // genuinely different explanation is not mistaken for a repeat.
  return normalizeUnicode(String(text || '').toLowerCase())
    .replace(/[^\p{L}\p{N}+\-÷/= ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Content words a reply contributes, used to decide whether an explanation
 * actually said anything new. Short function words are dropped so that
 * "let's", "the", "you" cannot inflate similarity.
 */
function contentTokens(text) {
  const STOP = new Set(['this', 'that', 'with', 'from', 'have', 'here', 'what', 'your', 'lets',
    'then', 'them', 'they', 'will', 'would', 'about', 'which', 'there', 'their', 'been', 'were',
    'want', 'need', 'know', 'like', 'just', 'also', 'into', 'when', 'does', 'できる']);
  return new Set((normalizeUnicode(String(text || '').toLowerCase())
    .match(/[\p{L}\p{N}]{4,}/gu) || []).filter(word => !STOP.has(word)));
}

/** Jaccard overlap of content words: 1 = identical vocabulary, 0 = disjoint. */
export function replyContentOverlap(a, b) {
  const A = contentTokens(a);
  const B = contentTokens(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const word of A) if (B.has(word)) shared += 1;
  return shared / new Set([...A, ...B]).size;
}

/**
 * Progress-aware repetition: is this reply an ineffective repeat of the previous
 * turn *given what the learner just did*?
 *
 * A turn is a loop only when the tutor is asking the SAME thing again AND
 * nothing about the learner's situation moved. Deliberately NOT a loop:
 *   - the graph advanced (real progress), unless a separately open concern
 *     remains unanswered (progress on the math does not resolve that question);
 *   - the scaffold went deeper (`depthChanged`) — a more decomposed version of
 *     the same request is legitimate escalation;
 *   - the reply supplies substantially new content (a definition, a worked
 *     partial calculation, a different representation), even with no graph
 *     advancement. Explaining a term without advancing the graph IS teaching.
 *
 * Returns a reason string when it is a loop, otherwise null, so callers can log
 * *why* a reply was rejected.
 */
export function ineffectiveRepeatReason(session, reply, context = {}) {
  const { graphAdvanced = false, depthChanged = false, recapRequested = false, openConcernPending = false } = context;
  const next = String(reply || '').trim();
  if (!next || (graphAdvanced && !openConcernPending) || depthChanged || recapRequested) return null;
  // An A -> B -> A alternation escaped the previous last-reply-only check: once B had been
  // delivered, A was no longer a repeat of the immediately previous reply and shipped
  // unchanged (saved s4q02 T5-T12 fixture). Compare against every assistant reply that
  // belongs to this unresolved task, while progress, a task change and an explicit recap
  // request still clear the check.
  const previousReplies = openConcernPending
    ? recentAssistantReplies(session)
    : assistantRepliesForCurrentTask(session);
  for (const previous of previousReplies) {
    const reason = ineffectiveRepeatAgainst(previous, next);
    if (reason) return reason;
  }
  return null;
}

function ineffectiveRepeatAgainst(last, next) {
  if (!last || !next) return null;

  const sameCore = tutorRequestCore(last) === tutorRequestCore(next) && tutorRequestCore(next) !== '';
  if (!sameCore) {
    // Different ask. Only a near-duplicate body is still a repeat.
    return replyContentOverlap(last, next) >= 0.92 ? 'near_duplicate_body' : null;
  }
  // Same ask. Legitimate only if the surrounding teaching genuinely added
  // MATHEMATICAL content — new quantities, relations or named objects. Judging
  // this by proportional word novelty alone fails on short asks, where a single
  // prepended apology can look like 40% "new" vocabulary while teaching nothing.
  const added = addedSubstantiveTokens(last, next);
  if (added.mathematical > 0) return null;
  // No new mathematical substance. Ordinary novel words must NOT buy a pass:
  // that is how a polite lead-in laundered an unchanged ask under the previous
  // check. Requiring "new words that are not filler" is also too weak, because
  // any apology contributes a few. The reliable signal is whether the reply says
  // anything substantial BEYOND the ask it is repeating: compare the non-question
  // teaching text of the two turns.
  if (added.teachingChars >= 60) return null;
  return replyFingerprint(last) === replyFingerprint(next)
    ? 'verbatim_repeat'
    : 'reframed_same_request';
}

/** Text outside the questions: the explanation a turn contributes. */
function teachingBody(text) {
  return String(text || '')
    .split(/(?<=[?？])/u)
    .map(part => (/[?？]/u.test(part) ? '' : part))
    .join(' ')
    .replace(/[^\p{L}\p{N}+\-÷/=. ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * What a reply adds over the previous one.
 *
 * `mathematical`  — new numbers or relations: the learner got something to work with.
 * `teachingChars` — how much NEW non-question explanation this turn contributes
 *                   that the previous turn did not already contain. An apology
 *                   scores near zero; a definition or worked step scores high.
 */
function addedSubstantiveTokens(previous, next) {
  const prevText = normalizeUnicode(String(previous || '').toLowerCase());
  const nextText = normalizeUnicode(String(next || '').toLowerCase());

  const prevNumbers = new Set(prevText.match(/\d+(?:[.,]\d+)?/g) || []);
  const nextNumbers = new Set(nextText.match(/\d+(?:[.,]\d+)?/g) || []);
  const newNumbers = [...nextNumbers].filter(n => !prevNumbers.has(n));

  const relationCount = text => (text.match(/[=≈<>]|\bsin\b|\bcos\b|\btan\b|\bsqrt\b|√|\bdivided by\b|\btimes\b|\bsquared\b/g) || []).length;
  const newRelations = Math.max(0, relationCount(nextText) - relationCount(prevText));

  // Sentence-level novelty of the explanation, so re-used framing does not count.
  const prevSentences = new Set(teachingBody(prevText).split(/(?<=\.)\s+/).map(s => s.trim()).filter(Boolean));
  const newSentences = teachingBody(nextText).split(/(?<=\.)\s+/)
    .map(s => s.trim())
    .filter(s => s && !prevSentences.has(s) && !DISCOURSE_SENTENCE.test(s));

  return {
    mathematical: newNumbers.length + newRelations,
    teachingChars: newSentences.join(' ').length,
  };
}

/** A sentence that is purely conversational repair, contributing no teaching. */
const DISCOURSE_SENTENCE = /^(?:(?:i\s+)?(?:am\s+)?(?:so\s+)?sorry|i\s+apolog|my\s+apolog|no\s+problem|sure|of\s+course|okay|alright|let(?:'?s| us)?\s+(?:try|focus|come\s+back|look|revisit|go)|we(?:'?ll| will)\s+try|that(?:'?s| is)\s+okay|désolé|pardon|je\s+m'?excuse|reprenons|essayons|d'?accord)\b[^.]*\.?$/i;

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

/** Count consecutive turns without mastery or validated active-step evidence. */
export function recordGraphStall(session, conceptId, progressed, attemptLevel = 'none') {
  if (!conceptId) return 0;
  if (!session.graphStallCounts) session.graphStallCounts = {};
  if (progressed || ['partial', 'complete'].includes(attemptLevel)) {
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
