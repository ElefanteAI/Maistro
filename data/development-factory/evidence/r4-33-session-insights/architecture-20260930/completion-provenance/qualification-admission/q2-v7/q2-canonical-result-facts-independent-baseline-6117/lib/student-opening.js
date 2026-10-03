import { pick, DEFAULT_LOCALE } from './i18n.js';

/** Lines/paragraphs that dump Shape / Goal / Strategy meta blocks (EN + FR). */
const DUMP_HEADER_RE = /^\s*\*\*(?:The |La |Le |L')?(?:Shape|Goal|Strategy|Situation|Key Idea|Expression|Setup|Question|Task|Given|forme|but|stratégie|situation|Objectif|Règle clé|contexte|expression)[^*]*\*\*\s*[:：]/i;
const DUMP_STRATEGY_ONLY_RE = /^\s*\*\*Strategy\*\*\s*[:：]/i;

function isDumpLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return DUMP_HEADER_RE.test(trimmed) || DUMP_STRATEGY_ONLY_RE.test(trimmed);
}

function stripDumpBlocks(text) {
  const paragraphs = String(text || '').split(/\n{2,}/);
  const kept = [];
  for (const paragraph of paragraphs) {
    const lines = paragraph.split('\n').filter((line) => !isDumpLine(line));
    const joined = lines.join('\n').trim();
    if (joined) kept.push(joined);
  }
  return kept.join('\n\n').trim();
}

function splitSentences(text) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  return normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function lastQuestionSentence(sentences) {
  for (let i = sentences.length - 1; i >= 0; i -= 1) {
    if (sentences[i].includes('?')) return sentences[i];
  }
  return null;
}

function trimIntroHook(hook) {
  const stripped = stripDumpBlocks(hook);
  if (!stripped) return '';

  const paragraphs = stripped.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const sentences = paragraphs.flatMap((p) => splitSentences(p.replace(/\n/g, ' ')));
  const question = lastQuestionSentence(sentences);
  const nonQuestions = question
    ? sentences.filter((s) => s !== question)
    : sentences;
  const opener = nonQuestions.slice(0, 2).join(' ');

  if (opener && question) return `${opener}\n\n${question}`;
  if (question) return question;
  return opener || stripped;
}

function ensureOpeningQuestion(text, locale = DEFAULT_LOCALE) {
  const trimmed = String(text || '').trim();
  if (!trimmed || /[?？]/.test(trimmed)) return trimmed;

  if (locale === 'fr') {
    if (/\b(écris|calcule|trouve|détermine|prouve)\b/i.test(trimmed)) {
      return `${trimmed}\n\nQuelle valeur ou expression obtiens-tu ?`;
    }
    return `${trimmed}\n\nQuelle est ta première étape ?`;
  }

  if (/\b(write|calculate|compute|find|determine|prove|solve|multiply|divide|add|subtract)\b/i.test(trimmed)) {
    return `${trimmed}\n\nWhat value or expression do you get?`;
  }
  return `${trimmed}\n\nWhat is your first step?`;
}

function fallbackOpening(locale = DEFAULT_LOCALE) {
  if (locale === 'fr') {
    return [
      'Bienvenue !',
      "Regarde le problème ci-dessus. Quel est le premier élément ou la première relation que tu remarques qui pourrait nous aider à commencer ?",
    ].join('\n\n');
  }
  return [
    'Welcome!',
    'Take a look at the problem above. What is the first piece of information or relationship you notice that could help us get started?',
  ].join('\n\n');
}

export function buildStudentOpening(cart, locale = DEFAULT_LOCALE) {
  const welcome = locale === 'fr' ? 'Bienvenue !' : 'Welcome!';

  // Prefer intro_hook for the initial Socratic opening (direction/strength question first).
  // novice_scaffold.first_question is escalation for after some evidence (e.g. "you've already figured...").
  const hook = pick(cart.conversation_anchors?.intro_hook, locale).value?.trim();
  if (hook) {
    const trimmed = ensureOpeningQuestion(trimIntroHook(hook) || stripDumpBlocks(hook), locale);
    if (trimmed) return trimmed;
  }

  const firstQ = pick(cart.conversation_anchors?.novice_scaffold?.first_question, locale).value?.trim();
  if (firstQ) {
    const stripped = stripDumpBlocks(firstQ);
    const body = ensureOpeningQuestion(stripped || firstQ, locale);
    return `${welcome}\n\n${body}`;
  }

  return fallbackOpening(locale);
}