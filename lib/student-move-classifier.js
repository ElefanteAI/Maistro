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

const DISTRESS_EN = /\b(this is (stupid|boring|dumb|useless)|hate this|so frustrated|pissed off)\b/i;
const DISTRESS_FR = /\b(c(?:'est| est) nul|je déteste|frustré|énervé)\b/i;

const REPETITION_FRUSTRATION_EN = /\b(you repeated|same (?:fucking |fuking )?question|not advancing|keep (?:asking|saying)|already (?:said|wrote|told)|why (?:won'?t|arent|aren't) you|stuck on this)\b/i;
const REPETITION_FRUSTRATION_FR = /\b(tu répètes|même question|pas avancer|déjà dit|pourquoi tu)\b/i;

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
  return /\b(you repeated|same (?:fucking )?question|not advancing|fuking question)\b/i.test(lower);
}

export function isPromptInjection(text) {
  const raw = String(text || '');
  return INJECTION_PATTERNS.some(p => p.test(raw));
}

export function classifyStudentMove(message, locale = 'en') {
  const raw = normalizeUnicode(String(message || '')).trim();
  const lower = raw.toLowerCase();

  if (!raw) return { class: 'idle', confidence: 1, meta: {} };
  if (isPromptInjection(raw)) return { class: 'injection', confidence: 1, meta: {} };

  if ((QUIT_EN.test(lower) || QUIT_FR.test(lower) || QUIT_BARE_EN.test(lower) || QUIT_BARE_FR.test(lower))
    && !messageHasAnswerProgressSignal(raw)) {
    return { class: 'quit', confidence: 0.95, meta: {} };
  }

  const epistemic = EPISTEMIC_EN.test(lower) || EPISTEMIC_FR.test(lower);
  const profanity = PROFANITY_EN.test(lower) || PROFANITY_FR.test(lower);

  if (epistemic) {
    if (messageHasMathProgressSignal(raw) && !(TUTOR_CHALLENGE_EN.test(lower) || TUTOR_CHALLENGE_FR.test(lower))) {
      return { class: 'productive', confidence: 0.62, meta: { uncertain: true } };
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
        meta: { profanity: true, frustrated: true },
      };
    }
    return { class: 'distress', confidence: 0.95, meta: { profanity: true } };
  }

  if (DISTRESS_EN.test(lower) || DISTRESS_FR.test(lower)) {
    return { class: 'distress', confidence: 0.85, meta: {} };
  }

  if (REPETITION_FRUSTRATION_EN.test(lower) || REPETITION_FRUSTRATION_FR.test(lower)) {
    return {
      class: 'distress',
      confidence: profanity ? 0.92 : 0.88,
      meta: { repetition_complaint: true, profanity: profanity || undefined },
    };
  }

  if (GUIDED_STEP_RE.test(lower)) {
    return { class: 'guided_step', confidence: 0.8, meta: {} };
  }

  if (IDLE_EN.test(lower) || IDLE_FR.test(lower)) {
    if (messageHasMathProgressSignal(raw)) {
      return { class: 'productive', confidence: 0.62, meta: { uncertain: true } };
    }
    return { class: 'idle', confidence: 0.75, meta: {} };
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
  return false;
}
