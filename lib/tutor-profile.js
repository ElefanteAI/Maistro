/**
 * Tutor provider profiles:
 * - test: Ollama (local) — CI / simulator / dev gate
 * - production: DeepSeek — student-facing default when configured
 */

export const TUTOR_PROFILES = {
  test: { provider: 'ollama', label: 'Test (Ollama)' },
  production: { provider: 'deepseek', label: 'Production (DeepSeek)' },
};

export function resolveTutorProfile(req) {
  const header = String(req?.headers?.['x-maestro-tutor-profile'] || '').trim().toLowerCase();
  const env = String(process.env.MAESTRO_TUTOR_PROFILE || '').trim().toLowerCase();
  const key = header || env || 'test';
  return TUTOR_PROFILES[key] ? key : 'test';
}

export function isStudentResponsePlane(req) {
  return String(req?.headers?.['x-maestro-response-plane'] || '').trim().toLowerCase() === 'student';
}

export function providerForProfile(profileKey, { isProviderAvailable, LOCAL_PROVIDER_ID }) {
  const profile = TUTOR_PROFILES[profileKey] || TUTOR_PROFILES.test;
  if (profile.provider === 'ollama') return LOCAL_PROVIDER_ID;
  if (isProviderAvailable(profile.provider)) return profile.provider;
  return LOCAL_PROVIDER_ID;
}

export function resolveTutorProvider(req, deps) {
  const profile = resolveTutorProfile(req);
  const requiredProvider = TUTOR_PROFILES[profile]?.provider || 'ollama';
  const providerId = providerForProfile(profile, deps);
  const degraded = requiredProvider !== 'ollama' && providerId === deps.LOCAL_PROVIDER_ID;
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