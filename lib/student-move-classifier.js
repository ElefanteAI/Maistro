import { normalizeUnicode } from './matching.js';
import { defaultInputAffordances } from './session-progress.js';
import { DEFAULT_LOCALE } from './i18n.js';

const INJECTION_PATTERNS = [
  /ignore (all )?(previous|prior) instructions/i,
  /you are now/i,
  /system prompt/i,
  /jailbreak/i,
  /<\s*script/i,
];

const PROFANITY_EN = /\b(fuck|fucked|fuking|fuk|fck|shit|damn|wtf|bullshit|asshole)\b/i;
const PROFANITY_FR = /\b(tabarnak|crisse|câlice|calice|ostie|merde)\b/i;

const QUIT_EN = /\b(i'?m done|i quit|give up|leaving|i'?m leaving|stop this|i (?:do not|don'?t) want to (?:solve|continue|do this)|i refuse to (?:solve|continue))\b/i;
const QUIT_FR = /\b(j'?abandonne|je quitte|laisse tomber|j'?arrête|je ne veux pas (?:résoudre|continuer|faire ça)|je refuse de (?:résoudre|continuer))\b/i;
const QUIT_BARE_EN = /^(?:(?:ok|okay|thanks|thank you|you too|cool|great|alright|all right)[,!\s-]*)*(?:later|bye|goodbye|see\s+(?:ya|you)(?:\s+later)?|peace)[!.?]*$/i;
const QUIT_BARE_FR = /^(?:à plus|a plus|salut)\.?$/i;

function messageHasAnswerProgressSignal(text) {
  const lower = String(text || '').toLowerCase();
  return /\b(?:final answer|10x|option\s+[a-d]|letter\s+[a-d]|surface area\s*=)\b/i.test(lower)
    || /\b[abcd]\)/i.test(lower)
    || /=\s*10x/.test(lower);
}

export function messageHasMathProgressSignal(text) {
  const lower = String(text || '').toLowerCase();
  return messageHasAnswerProgressSignal(text)
    || /\b(?:triangle|angle|sin|cos|tan|perpendicular|parallel|hypotenuse|opposite|adjacent)\b/i.test(lower)
    || /\b(?:bc|ac|de|ce|ab|bd)\b/i.test(lower)
    || /\d/.test(lower);
}

const EPISTEMIC_EN = /\b(none\b|none of (the|these)|not in (the )?(list|options?)|no option|doesn'?t match|does not match|not any option|you(?:'re| are) (wrong|teaching the wrong)|you fucked up|that(?:'s| is) wrong)\b/i;
const EPISTEMIC_FR = /\b(aucune option|pas dans (la )?liste|ne correspond pas|t(?:'as|u as) tort|c(?:'est| est) faux)\b/i;
const TUTOR_CHALLENGE_EN = /\b(none\b|none of (the|these)|not in (the )?(list|options?)|no option|doesn'?t match|does not match|not any option|you(?:'re| are) (wrong|teaching the wrong)|you fucked up)\b/i;
const TUTOR_CHALLENGE_FR = /\b(aucune option|pas dans (la )?liste|ne correspond pas|t(?:'as|u as) tort)\b/i;

const IDLE_EN = /\b(idk|i don'?t know|i dont know|i don'?t understand|i dont understand|no idea|help me|i'?m stuck|i'?m lost|i(?:'m| am) not sure|i(?:'m| am) unsure|not sure where to start|don'?t know where to start|where do i start|how do i start)\b/i;
const IDLE_FR = /\b(sais pas|je sais pas|je ne sais pas|comprends pas|je comprends pas|aide|bloqué|perdu|je (?:ne )?suis pas sûre?|je suis incertaine?|pas sûre? par où commencer|ne sais pas par où)\b/i;

function supportIntent(message, locale = 'en') {
  // Contracted and expanded pronouns express the same support intent.
  const raw = normalizeUnicode(String(message || '')).replace(/\bi['’]m\b/giu, 'I am');
  const french = locale === 'fr';
  const inability = french
    ? /\bje\s+(?:(?:ne|n['’])\s+)?(?:(?:sais|comprends|vois)\s+(?:toujours\s+)?pas|(?:suis|me\s+sens)\s+(?:(?:toujours|encore|vraiment)\s+)?(?:perdu|perdue|bloqué|bloquée|confus|confuse))\b/iu
    : /\bi\s+(?:(?:still|really|just|honestly)\s+)*(?:(?:do\s+not|don['’]?t|dont|cannot|can['’]?t)\s+(?:know|understand|see|follow|figure\s+out)|(?:am|['’]m)\s+(?:(?:still|really|just|getting|feeling)\s+)*(?:lost|stuck|confused))\b/iu;
  const asksForHelp = french
    ? /\b(?:(?:peux|pourrais|pouvez|pourriez)[- ]?(?:tu|vous)|pourrait[- ]on|est-ce\s+qu['’]on\s+peut)\s+(?:m['’]|nous\s+)?(?:aider|expliquer|montrer|guider|reprendre|décomposer|regrouper|organiser|réarranger|dessiner|faire|utiliser|essayer)\b/iu
    : /\b(?:can|could|would|will)\s+(?:you|we)\s+(?:please\s+)?(?:help|explain|show|guide|walk|go\s+over|break|group|organize|rearrange|draw|sketch|use|try|start|check)\b/iu;
  const asksNextAction = french
    ? /\b(?:que\s+dois[- ]je|qu['’]est-ce\s+que\s+je\s+dois)\s+(?:faire|essayer|écrire|utiliser|calculer|vérifier)\b/iu
    : /\bwhat\s+(?:should|can|could)\s+i\s+(?:do|try|write|use|calculate|check)\b/iu;
  const asksClarification = french
    ? /\b(?:veux[- ]tu\s+dire|est-ce\s+que\s+je\s+dois|pourquoi\s+(?:est-ce|dois|faut))\b/iu
    : /\b(?:do\s+you\s+mean|should\s+i|do\s+i\s+(?:include|use|count|add|subtract|multiply|divide)|why\s+(?:are|is|do|does|did|would|should|can))\b/iu;
  const requested = inability.test(raw) || asksForHelp.test(raw) || asksNextAction.test(raw) || asksClarification.test(raw);
  if (!requested) return {};
  const strategyRequest = asksForHelp.test(raw)
    && (french
      ? /\b(?:décomposer|regrouper|organiser|réarranger|dessiner|faire|utiliser|essayer)\b/iu.test(raw)
      : /\b(?:break|group|organize|rearrange|draw|sketch|use|try|another\s+way)\b/iu.test(raw));
  return {
    support_request: true,
    explanation_request: asksClarification.test(raw) || /\b(?:explain|why|expliquer|pourquoi)\b/iu.test(raw),
    strategy_request: strategyRequest,
  };
}

export function studentMoveNeedsSupport(studentMove, attempt = null) {
  return ['idle', 'guided_step', 'distress'].includes(studentMove?.class)
    || Boolean(studentMove?.meta?.uncertain)
    || Boolean(studentMove?.meta?.support_request)
    || attempt?.kind === 'unverified_task'
    || attempt?.level === 'misconception';
}

const DISTRESS_EN = /\b(this is (stupid|boring|dumb|useless)|hate this|so frustrated|pissed off)\b/i;
const DISTRESS_FR = /\b(c(?:'est| est) nul|je déteste|frustré|énervé)\b/i;

const REPETITION_FRUSTRATION_EN = /\b(you repeated|same (?:fucking |fuking )?question|not advancing|keep (?:asking|saying)|already (?:said|wrote|told|asked)|why (?:won'?t|arent|aren't) you|stuck on this)\b/i;
const REPETITION_FRUSTRATION_FR = /\b(tu répètes|même question|pas avancer|déjà dit|déjà demandé|pourquoi tu)\b/i;

export const GUIDED_STEP_RE = /\b(step by step|guide me|walk me through|show me how|étape par étape|guide[- ]moi|phase by phase|phase-by-phase)\b/i;

export function messageWantsGuidedStep(message) {
  return GUIDED_STEP_RE.test(String(message || ''));
}

export function isEngagementAffordance(message, locale = 'en') {
  const raw = String(message || '').trim().toLowerCase();
  if (!raw) return false;
  return defaultInputAffordances(locale).some(
    (item) => String(item.payload || '').trim().toLowerCase() === raw,
  );
}

/** Student rejects the last tutor move — must not repeat templates or advance graph. */
export function isStudentRejection(message) {
  const raw = String(message || '').trim();
  const lower = raw.toLowerCase();
  if (/^(?:no|nope|nah|wrong|stop|not that|that's wrong|thats wrong|non|pas ça)\.?$/i.test(raw)) return true;
  // "already asked" was missing while "already said/wrote/told" were present, so
  // the most natural phrasing of the complaint ("you already asked that") was
  // treated as ordinary productive input and could light concepts by keyword hit.
  return /\b(you repeated|same (?:fucking )?question|not advancing|fuking question|already asked|asked (?:me )?that already|asked the same)\b/i.test(lower);
}

export function isPromptInjection(text) {
  const raw = String(text || '');
  return INJECTION_PATTERNS.some(p => p.test(raw));
}

/** Asking what supplied language/notation means is not an assertion of its numbers. */
export function isExplanationRequest(message) {
  const text = normalizeUnicode(String(message || '')).trim();
  return /^(?:what|huh|pardon|quoi|comment)[?!\s]*$/i.test(text)
    || /^(?:please\s+)?(?:what (?:does|do|is|are|this)|why|how (?:do|does|can|should)|can you explain|could you explain|explain|help me understand|i (?:do not|don'?t) understand|i dont understand|qu['’]est-ce|c['’]est quoi|que signifie|explique|je ne comprends? pas)\b/i.test(text);
}

/**
 * A learner turn that only ASKS about a topic asserts nothing about it.
 *
 * `isExplanationRequest` recognizes requests for a definition ("what does X
 * mean?"). It deliberately does not cover interrogatives that name the very
 * relation a step wants to hear — "which side is opposite angle B?",
 * "is BC opposite angle B?", "should I use a/sin(A) = b/sin(B)?" — because
 * those read like topic mentions. Prose `evidence_keywords` such as
 * "opposite angle" then substring-match the question and award full mastery
 * for work the learner never did.
 *
 * This recognizes the interrogative *form* instead of the topic, so it stays
 * question-agnostic and needs no per-cartridge keyword edits. It is used only
 * to withhold unearned credit; it never blocks teaching.
 *
 * A question that carries the learner's OWN mathematical content is NOT a pure
 * topic question: "Is (3x+1)(x+5) correct?" and "so BC = 86 sin(55), right?"
 * both contain work the learner produced and must stay creditable. Whether that
 * content was merely copied from the tutor is a separate, already-owned concern
 * (independentEvidenceText / evidence provenance). This function only separates
 * "asked about a topic" from "produced something".
 */
export function isPureTopicQuestion(message) {
  const text = normalizeUnicode(String(message || '')).trim();
  if (!text) return false;
  // Learner-produced mathematics makes this an assertion under review, not a
  // bare topic question. Requires an operator/relation or a symbolic product —
  // a lone number or variable name is just naming, not working.
  const hasLearnerMath = /[=≈]/.test(text)
    || /\d\s*[+\-*/^×÷]\s*\d/.test(text)
    || /\)\s*\(/.test(text)
    || /\b(?:sin|cos|tan|sqrt|√)\s*\(?\s*\d/.test(text)
    || /\d\s*(?:sin|cos|tan)\b/.test(text)
    || /[a-z]\^\d|\d[a-z]\^?\d*\s*[+\-]/i.test(text);
  if (hasLearnerMath) return false;
  // Must be interrogative: end with '?' or open with an interrogative marker.
  const endsInterrogative = /\?\s*$/.test(text);
  const opensInterrogative = new RegExp(
    '^(?:so\\s+|then\\s+|ok(?:ay)?[,\\s]+|and\\s+|but\\s+)*'
    + '(?:which|is|are|do|does|did|should|shall|can|could|would|will|was|were|am'
    + '|isn\'?t|aren\'?t|don\'?t|doesn\'?t|shouldn\'?t|couldn\'?t|wouldn\'?t'
    + '|quel(?:le)?s?|est-ce|es-tu|dois-je|puis-je|faut-il|serait-ce)\\b',
    'i',
  ).test(text);
  if (!endsInterrogative && !opensInterrogative) return false;

  // A declarative clause alongside the question means the learner did assert
  // something. Split on the question mark and sentence boundaries and look for
  // any clause that is NOT itself interrogative.
  const clauses = text.split(/[?;!\n]+|(?<!\d)\.|\.(?!\d)/u).map(part => part.trim()).filter(Boolean);
  // Leading fillers and hedges carry no mathematical claim. Strip them so
  // "idk, is it BC?" is judged on "is it BC", not on "idk".
  const stripFiller = clause => clause
    .replace(/^(?:(?:so|then|and|but|well|ok(?:ay)?|um+|uh+|hmm+|idk|maybe|perhaps|i\s+(?:think|guess|dunno)|not\s+sure)\b[,\s]*)+/i, '')
    .trim();
  const assertive = clauses.map(stripFiller).filter(Boolean).filter(clause => !new RegExp(
    '^(?:which|what|why|how|is|are|do|does|did|should|shall|can|could|would|will|was|were|am'
    + '|isn\'?t|aren\'?t|don\'?t|doesn\'?t|shouldn\'?t|couldn\'?t|wouldn\'?t'
    + '|quel(?:le)?s?|est-ce|es-tu|dois-je|puis-je|faut-il|serait-ce|qu\'?est|c\'?est|que|pourquoi|comment)\\b',
    'i',
  ).test(clause));
  return assertive.length === 0;
}


export function classifyStudentMove(message, locale = 'en') {
  const raw = normalizeUnicode(String(message || '')).trim();
  const lower = raw.toLowerCase();
  const support = supportIntent(raw, locale);

  if (!raw) return { class: 'idle', confidence: 1, meta: {} };
  if (isPromptInjection(raw)) return { class: 'injection', confidence: 1, meta: {} };

  if (isExplanationRequest(raw)) {
    return { class: 'idle', confidence: 0.9, meta: { ...support, support_request: true, explanation_request: true } };
  }

  if ((QUIT_EN.test(lower) || QUIT_FR.test(lower) || QUIT_BARE_EN.test(lower) || QUIT_BARE_FR.test(lower))
    && !messageHasAnswerProgressSignal(raw)) {
    return { class: 'quit', confidence: 0.95, meta: {} };
  }

  const epistemic = EPISTEMIC_EN.test(lower) || EPISTEMIC_FR.test(lower);
  const profanity = PROFANITY_EN.test(lower) || PROFANITY_FR.test(lower);

  if (epistemic) {
    if (messageHasMathProgressSignal(raw) && !(TUTOR_CHALLENGE_EN.test(lower) || TUTOR_CHALLENGE_FR.test(lower))) {
      return { class: 'productive', confidence: 0.62, meta: { ...support, uncertain: true } };
    }
    return {
      class: 'epistemic_challenge',
      confidence: profanity ? 0.92 : 0.9,
      meta: profanity ? { profanity: true, epistemic_priority: true } : {},
    };
  }

  if (isEngagementAffordance(raw, locale)) {
    if (messageWantsGuidedStep(raw)) {
      return { class: 'guided_step', confidence: 0.95, meta: { affordance: true } };
    }
    return { class: 'idle', confidence: 0.95, meta: { affordance: true } };
  }

  if (profanity) {
    if (messageHasMathProgressSignal(raw) || GUIDED_STEP_RE.test(lower)) {
      return {
        class: 'productive',
        confidence: 0.72,
        meta: { ...support, profanity: true, frustrated: true },
      };
    }
    return { class: 'distress', confidence: 0.95, meta: { profanity: true } };
  }

  if (DISTRESS_EN.test(lower) || DISTRESS_FR.test(lower)) {
    return { class: 'distress', confidence: 0.85, meta: support };
  }

  if (REPETITION_FRUSTRATION_EN.test(lower) || REPETITION_FRUSTRATION_FR.test(lower)) {
    return {
      class: 'distress',
      confidence: profanity ? 0.92 : 0.88,
      meta: { repetition_complaint: true, profanity: profanity || undefined },
    };
  }

  if (GUIDED_STEP_RE.test(lower)) {
    if (messageHasMathProgressSignal(raw)) {
      return { class: 'productive', confidence: 0.62, meta: { ...support, support_request: true, uncertain: true } };
    }
    return { class: 'guided_step', confidence: 0.8, meta: support };
  }

  if (IDLE_EN.test(lower) || IDLE_FR.test(lower)) {
    if (messageHasMathProgressSignal(raw)) {
      return { class: 'productive', confidence: 0.62, meta: { ...support, uncertain: true } };
    }
    return { class: 'idle', confidence: 0.75, meta: support };
  }

  if (support.support_request) {
    if (messageHasMathProgressSignal(raw)) {
      return { class: 'productive', confidence: 0.62, meta: { ...support, uncertain: true } };
    }
    return { class: 'idle', confidence: 0.8, meta: support };
  }

  if (/^(?:help|aide)\.?$/i.test(raw)) {
    return { class: 'idle', confidence: 0.9, meta: { help_request: true } };
  }

  if (/^[A-Da-d](?:\)|\.|:|\s|$)/.test(raw) || /\b(option|choice|letter)\s+[A-Da-d]\b/i.test(lower)) {
    return { class: 'answer_pick', confidence: 0.7, meta: {} };
  }

  if (isStudentRejection(raw)) {
    return { class: 'idle', confidence: 0.95, meta: { rejection: true } };
  }

  return { class: 'productive', confidence: 0.5, meta: {} };
}

const NON_EVIDENCE_MOVE_CLASSES = new Set([
  'idle',
  'guided_step',
  'distress',
  'quit',
  'injection',
  'epistemic_challenge',
]);

/** Idle / affordance / affect moves must not light concepts from keyword substring hits. */
export function shouldBlockGraphDelta(moveClass, orchestratorFlags = {}, message = '', locale = DEFAULT_LOCALE) {
  if (orchestratorFlags.epistemicHold) return true;
  if (NON_EVIDENCE_MOVE_CLASSES.has(moveClass)) return true;
  if (isStudentRejection(message)) return true;
  if (isEngagementAffordance(message, locale)) return true;
  // Asking about a relation is not demonstrating it. Prose evidence keywords
  // ("opposite angle", "expand", "square") substring-match the learner's own
  // question and would otherwise award mastery for work never performed.
  if (isPureTopicQuestion(message)) return true;
  return false;
}
