/** Shared live-session metrics — keep in sync with student-engine/evaluator.js thresholds. */

const PRAISE_WORD_PREFIX = String.raw`(?:^|(?<=[^A-Za-z0-9À-ÿ]))`;
const PRAISE_WORD_SUFFIX = String.raw`(?=$|[^A-Za-z0-9À-ÿ])`;
const PERFECT_CLAUSE_END = String.raw`(?=\s*(?:\*{1,2})?(?:[!.,;:—–?]|$))`;
const STANDALONE_PERFECT = String.raw`(?:^|[.!?;:\r\n—–-]\s*)(?:\*{1,2})?(?:(?:that(?:'s| is)|this is|c['’]est)\s+)?(?:perfect|parfait(?:e|es|s)?)${PERFECT_CLAUSE_END}`;
const LEARNER_DIRECTED_PERFECT = String.raw`${PRAISE_WORD_PREFIX}(?:your\s+[A-Za-zÀ-ÿ][A-Za-z0-9À-ÿ'’() -]{0,60}?\s+(?:is|was|looks?|seems?)\s+perfect|(?:ton|ta|tes|votre|vos)\s+[A-Za-zÀ-ÿ][A-Za-z0-9À-ÿ'’() -]{0,60}?\s+(?:est|sont|était|étaient|semble|semblent)\s+parfait(?:e|es|s)?)${PERFECT_CLAUSE_END}`;

export const POSITIVE_ACKNOWLEDGEMENT_RE = new RegExp(
  `${STANDALONE_PERFECT}|${LEARNER_DIRECTED_PERFECT}|${PRAISE_WORD_PREFIX}(?:exactly|correctly(?!\\s+checked\\b)|correct(?!\\s+[A-Za-z0-9])|spot on|excellent work|great work|nice work|(?:good|nice)\\s+start|on the right track|almost there|bon début|bonne piste|sur la bonne voie|well done|you got|you found|moves the reasoning forward|fait avancer le raisonnement|that(?:'s| is)\\s+(?:(?:absolutely|completely|entirely|quite|indeed)\\s+)?right|you(?:'re| are)\\s+(?:(?:absolutely|completely|entirely|quite|indeed)\\s+)?(?:right|correct)|exactement|correctement|correcte?(?!\\s+[A-Za-z0-9À-ÿ])|excellent(?:e)?|tr[èe]s bien|bon travail|bien jou[ée]|bien not[ée]|c['’]est (?:juste|correct|bien not[ée])|tu as (?:tout à fait |entièrement |absolument )?raison)${PRAISE_WORD_SUFFIX}`,
  'i',
);

export const IDLE_RATIO_PASS = 0.30;
export const IDLE_RATIO_REVIEW = 0.40;
export const MAX_IDLE_STREAK_PASS = 3;
export const CONCEPTS_PER_TURN_PASS = 0.40;
export const TUTOR_QUESTION_RATIO_PASS = 0.45;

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
  return POSITIVE_ACKNOWLEDGEMENT_RE.test(String(reply || ''));
}

function teachingStatements(text) {
  const statements = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (!/[.!?;\r\n]/.test(character)) continue;
    // A soft line wrap can separate an acknowledgement from its claimed result.
    if (/[\r\n]/.test(character) && !/^(?:\r?\n)[ \t]*(?:\r?\n)/.test(text.slice(index))) continue;
    // A decimal point, including .25, is part of the mathematical statement.
    if (character === '.' && /\d/.test(text[index + 1] || '')
      && (index === 0 || /[\d\s(=+*/−-]/.test(text[index - 1]))) continue;
    let end = index + 1;
    while (end < text.length && /[.!?\s*_'"’”]/.test(text[end])) {
      if (text[end] === '.' && /\d/.test(text[end + 1] || '')) break;
      end += 1;
    }
    statements.push(text.slice(start, end));
    start = end;
    index = end - 1;
  }
  if (start < text.length) statements.push(text.slice(start));
  return statements;
}

function unsupportedPraiseStatement(statement) {
  const plain = statement.replace(/\*\*/g, '').trim()
    .replace(/\b(?:exactly|exactement)\s+(?=\d)/gi, '')
    .replace(/\b(what|how|where|when|why)\s+exactly\b/gi, '$1');
  return isDesyncReply(plain, 0, false, false)
    || /^you(?:'re| are) being careful[.!;\s]*$/i.test(plain);
}

// Remove a standalone praise clause only before a distinct question/instruction.
// Never turn "Exactly, the sum is 246" into the still-unsupported mathematical claim.
const PRAISE_BEFORE_TASK_RE = /^(?:\*\*)?(?:exactly|perfect|spot on|excellent(?: work)?|great work|nice work|well done|that(?:'s| is) right|you(?:'re| are) right|exactement|parfait(?:e)?|tr[èe]s bien|bon travail|tu as raison)(?:\*\*)?\s*[,—–:]\s*(?=(?:what|which|how|why|can|could|try|add|subtract|divide|multiply|use|read|look|count|compare|quelle?|comment|pourquoi|peux|essaie|additionne|soustrais|divise|multiplie|utilise|compte)\b)/i;

/** Remove unsupported acknowledgement statements, preserving explanatory support. */
export function neutralizeDesyncPraise(reply, conceptDelta, allLit, cognitiveProgress = false) {
  const text = String(reply || '');
  if (allLit || (Number(conceptDelta) || 0) > 0 || !isDesyncReply(text, conceptDelta, allLit, cognitiveProgress)) {
    return text;
  }
  return teachingStatements(text)
    .map(statement => statement.replace(PRAISE_BEFORE_TASK_RE, ''))
    .filter(statement => !unsupportedPraiseStatement(statement))
    .join('')
    .trim();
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
