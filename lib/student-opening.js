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
  const firstQ = pick(cart.conversation_anchors?.novice_scaffold?.first_question, locale).value?.trim();
  if (firstQ) {
    const stripped = stripDumpBlocks(firstQ);
    return stripped ? `${welcome}\n\n${stripped}` : `${welcome}\n\n${firstQ}`;
  }

  const hook = pick(cart.conversation_anchors?.intro_hook, locale).value?.trim();
  if (hook) {
    const trimmed = trimIntroHook(hook);
    if (trimmed) return trimmed;
  }
  return fallbackOpening(locale);
}