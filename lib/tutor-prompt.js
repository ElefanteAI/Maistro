import { pick, pickArray, localePromptPrefix, DEFAULT_LOCALE } from './i18n.js';
import { getNextBlockedConcept, humanizeConceptId } from './session-progress.js';

export function buildTutorPrompt(cart, session, locale = DEFAULT_LOCALE, activeStepId = null) {
  const stepId = activeStepId || getNextBlockedConcept(cart, session)[0];
  const concept = stepId ? cart.concepts?.[stepId] : null;
  const stepLabel = stepId ? humanizeConceptId(stepId, locale) : '';
  const oneHint = concept ? (pick(concept.formula_explanation, locale).value || '') : '';
  const problemText = pick(cart.problem_text, locale).value || cart.problem_text || '';
  const leakage = pickArray(cart.guardrails?.leakage_patterns, locale).value || [];
  const guardLines = leakage.slice(0, 6).map(p => `  - "${p}"`).join('\n');
  const allLit = session.litCount === session.totalConcepts;

  return `${localePromptPrefix(locale)}You are MAESTRO, a Socratic math tutor for Quebec Secondary students.

RULES:
- Ask ONE question per reply. Bold key terms with **.
- Never reveal the final answer or name the correct MC option.
- Never use internal words: concept IDs, LIT, BLOCKED, UNLIT, concept_eval.
- Do not restate the full problem or answer choices — the student sees them.
- Stay on the CURRENT STEP only.

PROBLEM (reference only):
${problemText}

CURRENT STEP:
${stepLabel || '(complete)'}

HINT (use at most one line, rephrase naturally):
${oneHint || '(no hint)'}

AVOID SAYING:
${guardLines || '  - (none)'}

${allLit
    ? 'All steps complete. Congratulate briefly and invite Next Question.'
    : ''}`;
}