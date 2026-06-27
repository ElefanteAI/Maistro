import { pick, DEFAULT_LOCALE } from './i18n.js';
import { humanizeConceptId } from './session-progress.js';
import { isAnswerConceptId } from './concept-evidence.js';

function activeStepFallback(cart, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = activeStepId ? cart.concepts?.[activeStepId] : null;
  const ns = cart.conversation_anchors?.novice_scaffold;
  if (!concept || activeStepId === 'understands_goal') {
    return pick(ns?.first_question, locale).value || '';
  }
  const skill = humanizeConceptId(activeStepId, locale);
  return locale === 'fr'
    ? `Reste sur cette etape : **${skill}**. Quelle ligne mathematique la justifie?`
    : `Stay on this step: **${skill}**. What math line proves it?`;
}

export function buildEpistemicRepairReply(cart, session, activeStepId, locale = DEFAULT_LOCALE, options = {}) {
  const concept = cart.concepts?.[activeStepId];
  const recovery = concept?.recovery_scaffold
    ? (pick(concept.recovery_scaffold, locale).value || '')
    : '';
  const skill = humanizeConceptId(activeStepId, locale);
  const stepLine = locale === 'fr'
    ? `Reprenons : **${skill}**.`
    : `Let's reset on: **${skill}**.`;

  const opener = options.profanity || options.frustrated
    ? (locale === 'fr'
      ? "Je vois la frustration — vérifions calmement avec les données du problème."
      : "I hear the frustration — let's verify calmly against the problem givens.")
    : (locale === 'fr'
      ? "Bonne réflexion — vérifions ensemble avec les données du problème."
      : "Good catch — let's verify against the problem givens.");

  if (isAnswerConceptId(activeStepId)) {
    return buildMcPickRepair(cart, locale, { includeOpener: true, stepLine });
  }

  const scaffold = recovery || activeStepFallback(cart, activeStepId, locale);
  const lines = [opener, stepLine, scaffold].filter(Boolean);
  return lines.join('\n\n');
}

function formatEngagementChoices(choices, locale = DEFAULT_LOCALE) {
  if (!Array.isArray(choices) || !choices.length) return '';
  const header = locale === 'fr' ? 'Voici tes options :' : 'Here are your options:';
  const lines = choices.map((choice, index) => {
    const label = pick(choice, locale).value || String(choice);
    return `${index + 1}. ${label}`;
  });
  return [header, ...lines].join('\n');
}

export function buildDistressReply(cart, locale = DEFAULT_LOCALE) {
  const er = cart.conversation_anchors?.engagement_response;
  if (er) {
    const empathy = pick(er.empathy, locale).value;
    const why = pick(er.why_it_matters, locale).value;
    const choices = formatEngagementChoices(er.choices, locale);
    return [empathy, why, choices].filter(Boolean).join('\n\n');
  }
  return locale === 'fr'
    ? "Je vois que c'est frustrant. Reprenons une seule petite étape — veux-tu un indice ou une pause de 30 secondes?"
    : "I hear you're frustrated. Let's take one small step — want a hint or a 30-second reset?";
}

/** First distress turns: empathy + active-step scaffold. Menu only after repeated distress. */
export function buildDistressScaffoldReply(cart, activeStepId, locale = DEFAULT_LOCALE, options = {}) {
  const distressStreak = Number(options.distressStreak) || 0;
  if (distressStreak >= 2) {
    return buildDistressReply(cart, locale);
  }
  const er = cart.conversation_anchors?.engagement_response;
  const empathy = er
    ? (pick(er.empathy, locale).value || '')
    : (locale === 'fr' ? "Je vois que c'est frustrant." : "I hear you're frustrated.");
  const concept = cart.concepts?.[activeStepId];
  const recovery = concept?.recovery_scaffold
    ? (pick(concept.recovery_scaffold, locale).value || '')
    : '';
  const scaffold = recovery || activeStepFallback(cart, activeStepId, locale);
  const nudge = locale === 'fr'
    ? 'Reprenons une seule petite étape :'
    : 'Let\'s take one small step:';
  return [empathy, nudge, scaffold].filter(Boolean).join('\n\n');
}

export function buildMcPickRepair(cart, locale = DEFAULT_LOCALE, options = {}) {
  const { includeOpener = false, stepLine = null, wrongAttempt = false } = options;
  const opener = locale === 'fr'
    ? "Bonne réflexion — vérifions ensemble avec les données du problème."
    : "Good catch — let's verify against the problem givens.";
  const mcPrompt = locale === 'fr'
    ? "Compare ton expression aux choix A, B, C et D dans l'énoncé. Quelle **lettre** correspond ?"
    : 'Compare your expression to choices A, B, C, and D in the problem. Which **letter** matches?';
  const problemText = pick(cart?.problem_text, locale).value || pick(cart?.problem_text, DEFAULT_LOCALE).value || '';
  const check = problemText
    ? (locale === 'fr'
      ? `Utilise seulement les choix de cet énoncé :\n${problemText}`
      : `Use only the choices from this problem:\n${problemText}`)
    : (locale === 'fr'
      ? "Utilise seulement les choix de l'énoncé actuel."
      : 'Use only the choices from the current problem statement.');
  const wrong = locale === 'fr'
    ? "Cette expression ne correspond pas exactement à une option — compare terme par terme avec A, B, C et D."
    : "That expression doesn't match one option exactly — compare term by term with A, B, C, and D.";
  const idleNudge = locale === 'fr'
    ? 'Quand tu es prêt(e), tape la **lettre** de ton choix (A, B, C ou D).'
    : 'When ready, type the **letter** of your choice (A, B, C, or D).';
  const parts = [];
  if (includeOpener) parts.push(opener);
  if (stepLine) parts.push(stepLine);
  parts.push(check);
  if (wrongAttempt) parts.push(wrong);
  parts.push(mcPrompt);
  parts.push(idleNudge);
  return parts.filter(Boolean).join('\n\n');
}

export function buildQuitClose(locale = DEFAULT_LOCALE) {
  return locale === 'fr'
    ? "D'accord — on s'arrête ici pour aujourd'hui. Tu peux revenir quand tu veux reprendre cette question."
    : "Okay — we'll stop here for now. You can come back anytime to pick up this question.";
}
