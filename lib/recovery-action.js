import { pick, DEFAULT_LOCALE } from './i18n.js';
import { normalizeUnicode } from './matching.js';
import { humanizeConceptId } from './session-progress.js';

export function buildSmallerOperationReply(cart, session, activeStepId, locale = DEFAULT_LOCALE) {
  const concept = cart?.concepts?.[activeStepId];
  if (!concept) return '';
  const formula = pick(concept.formula_explanation, locale).value || '';
  const usedTutorText = (session?.history || [])
    .filter(entry => (
      entry?.role === 'assistant'
      && /(?:smaller calculation|plus petit calcul)/i.test(String(entry.content || ''))
    ))
    .map(entry => normalizeUnicode(String(entry.content || '').toLowerCase()))
    .join('\n');
  const operation = String(formula)
    .split(/\n+/)
    .map(line => line.replace(/^[•*-]\s*/, '').trim())
    .map(line => line.includes('=') ? line.split('=', 1)[0].replace(/^.*?:\s*/, '').trim() : '')
    .filter(line => line.length >= 3 && line.length <= 100 && /\d/.test(line) && /[+−\-×*÷/]/.test(line))
    .find(line => !usedTutorText.includes(normalizeUnicode(line.toLowerCase())));
  if (!operation) return '';

  const label = humanizeConceptId(activeStepId, locale);
  const isSumStep = /(?:sum|total|add|somme|addition)/i.test(String(activeStepId || ''));
  if (locale === 'fr') {
    return [
      `Travaillons cette étape ensemble : **${label}**.`,
      `Essaie seulement ce plus petit calcul : **${operation}**.`,
      isSumStep ? 'Quel total donnent ces valeurs?' : 'Quelle valeur ce petit calcul donne-t-il?',
    ].join('\n\n');
  }
  return [
    `Let's work through this step together: **${label}**.`,
    `Try only this smaller calculation: **${operation}**.`,
    isSumStep ? 'What total do these values give?' : 'What value does this smaller calculation give?',
  ].join('\n\n');
}
