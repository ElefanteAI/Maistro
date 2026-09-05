import { pick, DEFAULT_LOCALE } from './i18n.js';
import { normalizeUnicode } from './matching.js';

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function asksForDefinition(message, topic, locale) {
  const raw = normalizeUnicode(String(message || '').toLowerCase());
  const token = escapeRegExp(normalizeUnicode(String(topic || '').replace(/_/g, ' ').toLowerCase()))
    .replace(/\s+/g, '\\s+');
  if (!token) return false;
  const topicMention = new RegExp(`(?<![\\p{L}\\p{N}_])${token}(?![\\p{L}\\p{N}_])`, 'iu');
  if (!topicMention.test(raw)) return false;
  const intent = locale === 'fr'
    ? /\b(?:qu['’]est[- ]ce que|c['’]est quoi|que signifie|définis?|explique(?:r|[- ]moi)?|je ne comprends? pas|aide[- ]moi à comprendre)\b/iu
    : /\b(?:what is|what does|what do|define|meaning of|explain|i don'?t understand|help me understand|need help with)\b/iu;
  return intent.test(raw);
}

export function directClarificationTopic(cart, message, locale = DEFAULT_LOCALE) {
  const clarifications = cart?.conversation_anchors?.clarification_responses || {};
  return Object.keys(clarifications).find(topic => asksForDefinition(message, topic, locale)) || null;
}

export function findDirectClarificationReply(cart, message, locale = DEFAULT_LOCALE, options = {}) {
  const topic = directClarificationTopic(cart, message, locale);
  if (topic) {
    const localizedResponse = cart.conversation_anchors.clarification_responses[topic];
    const explanation = String(pick(localizedResponse, locale).value || '').trim();
    if (!explanation) return null;
    const empathy = options.frustrated
      ? (locale === 'fr'
        ? 'Je comprends la frustration — répondons d’abord à ta question.'
        : "I hear the frustration — let's answer your question first.")
      : '';
    const check = locale === 'fr'
      ? 'Est-ce que cette définition est plus claire?'
      : 'Does that definition make more sense?';
    return {
      reply: [empathy, explanation.replace(/[?？]+\s*$/u, '.'), check].filter(Boolean).join('\n\n'),
      topic,
    };
  }
  return null;
}
