import { DEFAULT_LOCALE } from './i18n.js';
import { buildSlimInterceptorReply } from './pedagogy-selector.js';

/**
 * Slim interceptor wrap — correction + one question, no recovery_scaffold stack.
 */
export function formatInterceptorReply(cart, concept, conceptId, rawFeedback, locale = DEFAULT_LOCALE, options = {}) {
  return buildSlimInterceptorReply(cart, concept, conceptId, rawFeedback, locale, options);
}