import { pick, DEFAULT_LOCALE } from './i18n.js';
import { humanizeConceptId } from './session-progress.js';

export function buildEpistemicRepairReply(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart.concepts?.[activeStepId];
  const ns = cart.conversation_anchors?.novice_scaffold;
  const recovery = concept?.recovery_scaffold
    ? (pick(concept.recovery_scaffold, locale).value || '')
    : '';
  const formula = concept ? (pick(concept.formula_explanation, locale).value || '') : '';
  const skill = humanizeConceptId(activeStepId, locale);
  const stepLine = locale === 'fr'
    ? `Reprenons : **${skill}**.`
    : `Let's reset on: **${skill}**.`;

  const opener = locale === 'fr'
    ? "Bonne réflexion — vérifions ensemble avec les données du problème."
    : "Good catch — let's verify against the problem givens.";

  const scaffold = recovery || pick(ns?.first_question, locale).value || formula;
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

export function buildQuitClose(locale = DEFAULT_LOCALE) {
  return locale === 'fr'
    ? "D'accord — on s'arrête ici pour aujourd'hui. Tu peux revenir quand tu veux reprendre cette question."
    : "Okay — we'll stop here for now. You can come back anytime to pick up this question.";
}