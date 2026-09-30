/**
 * Shared rule: does a tutor reply make exactly ONE clear request of the learner?
 *
 * Extracted from `session-orchestrator.js` so the emit-time guard
 * (`tutor-math-guard.js`) and the recovery ladder share a single definition.
 * They previously disagreed: the ladder accepted question-free directives while
 * the guard still demanded a literal '?', so authored imperative scaffolds were
 * built and then rejected — leaving no legal reply and producing contained 503s
 * for students who had asked for help (observed live on s4q06 and s4q17).
 *
 * A request need not be a question. "Write cos(55°) = AB/86 and compute AB." is a
 * single unambiguous instruction. What must stay excluded is a reply issuing
 * several competing asks, because then the learner does not know what to do next.
 *
 * Locale-parameterised imperative verbs only — no cartridge IDs, no phrase
 * whitelists, so the rule transfers to every question.
 */
import { DEFAULT_LOCALE } from './i18n.js';

const RECOVERY_DIRECTIVE_VERBS = {
  en: /\b(?:write|compute|calculate|find|use|substitute|isolate|expand|multiply|divide|add|subtract|sketch|draw|list|start|apply|solve|set up|check|finish|give)\b/giu,
  fr: /\b(?:écris|écrire|calcule|calculer|trouve|trouver|utilise|utiliser|substitue|isole|isoler|développe|multiplie|divise|additionne|soustrais|dessine|trace|liste|commence|applique|résous|vérifie|termine|donne)\b/giu,
};

export function isSingleRecoveryDirective(text, locale = DEFAULT_LOCALE) {
  const body = String(text || '').trim();
  if (!body) return false;
  const pattern = RECOVERY_DIRECTIVE_VERBS[locale] || RECOVERY_DIRECTIVE_VERBS.en;
  // Count imperative clauses: sentences that instruct the learner to act.
  const sentences = body.split(/(?<=[.!;])\s+/u).map(s => s.trim()).filter(Boolean);
  const directives = sentences.filter(sentence => {
    pattern.lastIndex = 0;
    return pattern.test(sentence);
  });
  if (!directives.length) return false;
  if (directives.length <= 2) return true;
  // More than two instructions are acceptable only when they form ONE ordered
  // procedure rather than competing demands. Sequencing markers ("then",
  // "before", "first", "puis") make the order explicit, so the learner still
  // knows what to do next; without them, multiple asks are genuinely ambiguous.
  const sequenced = (locale === 'fr'
    ? /\b(?:puis|ensuite|avant|d'abord|enfin)\b/iu
    : /\b(?:then|next|before|first|after that|finally)\b/iu);
  return directives.slice(1).every(sentence => sequenced.test(sentence))
    || directives.filter(sentence => sequenced.test(sentence)).length >= directives.length - 2;
}
