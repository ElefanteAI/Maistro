import { isLlmPrimaryDelivery } from './llm-primary-policy.js';
import { HERMES_DEV_PROVIDER } from './hermes-development.js';

/**
 * Tutor provider profiles:
 * - local: configured Ollama model — LLM-primary student default (MAESTRO_LLM_PRIMARY)
 * - test: Ollama — CI / simulator / dev gate
 * - production: DeepSeek — cloud deploy when MAESTRO_TUTOR_PROFILE=production
 */

export const TUTOR_PROFILES = {
  test: { provider: 'ollama', label: 'Test (Ollama)' },
  local: { provider: 'ollama', label: 'Local (Ollama)' },
  production: { provider: 'deepseek', label: 'Production (DeepSeek)' },
  development: { provider: HERMES_DEV_PROVIDER, label: 'Synthetic development (Hermes)' },
};

export function resolveTutorProfile(req) {
  const header = String(req?.headers?.['x-maestro-tutor-profile'] || '').trim().toLowerCase();
  const env = String(process.env.MAESTRO_TUTOR_PROFILE || '').trim().toLowerCase();
  if (header && TUTOR_PROFILES[header]) return header;
  if (req && isLlmPrimaryDelivery(req)) return 'local';
  if (env && TUTOR_PROFILES[env]) return env;
  return 'test';
}

export function isStudentResponsePlane(req) {
  return String(req?.headers?.['x-maestro-response-plane'] || '').trim().toLowerCase() === 'student';
}

export function isTestInsightsPlane(req) {
  return String(req?.headers?.['x-maestro-test-insights'] || '').trim() === '1';
}

export function providerForProfile(profileKey, { isProviderAvailable, LOCAL_PROVIDER_ID }) {
  const profile = TUTOR_PROFILES[profileKey] || TUTOR_PROFILES.test;
  if (profile.provider === HERMES_DEV_PROVIDER) return HERMES_DEV_PROVIDER;
  if (profile.provider === 'ollama') return LOCAL_PROVIDER_ID;
  if (isProviderAvailable(profile.provider)) return profile.provider;
  return LOCAL_PROVIDER_ID;
}

export function resolveTutorProvider(req, deps) {
  const profile = resolveTutorProfile(req);
  const requiredProvider = TUTOR_PROFILES[profile]?.provider || 'ollama';
  const providerId = providerForProfile(profile, deps);
  const degraded = requiredProvider === HERMES_DEV_PROVIDER
    ? !deps.isProviderAvailable(HERMES_DEV_PROVIDER)
    : requiredProvider !== 'ollama' && providerId === deps.LOCAL_PROVIDER_ID;
  return { profile, providerId, requiredProvider, degraded };
}

export function productionFailClosedEnabled() {
  return process.env.MAESTRO_PRODUCTION_FAIL_CLOSED !== 'false';
}

export function productionTutorUnavailableResponse(locale = 'en') {
  return {
    error: 'tutor_unavailable',
    message: locale === 'fr'
      ? 'Le tuteur n\'est pas disponible pour le moment. Réessaie dans quelques minutes.'
      : 'The tutor is temporarily unavailable. Please try again in a few minutes.',
    tutor_profile: 'production',
    degraded: true,
  };
}
