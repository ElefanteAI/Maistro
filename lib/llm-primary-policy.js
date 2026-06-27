function isStudentPlane(req) {
  return String(req?.headers?.['x-maestro-response-plane'] || '').trim().toLowerCase() === 'student';
}

/**
 * LLM-primary delivery: local Llama (or configured tutor provider) teaches;
 * cartridge scripts are rare fallback only.
 *
 * MAESTRO_LLM_PRIMARY=false restores scaffold-first / progress_ack behavior.
 */
export function isLlmPrimaryDelivery(req) {
  const env = String(process.env.MAESTRO_LLM_PRIMARY ?? '').trim().toLowerCase();
  if (env === 'false' || env === '0' || env === 'off') return false;
  if (env === 'true' || env === '1' || env === 'on') return true;
  return Boolean(req && isStudentPlane(req));
}

export function cartridgeFallbackAllowed(req, reason) {
  const rare = new Set([
    'mastery_close',
    'misconception',
    'affect',
    'opening',
    'mc_wrong_pick',
    'tutor_unavailable',
    'guard_reject',
    'engagement',
    'proportion_setup',
    'proportion_template',
    'forced_template',
  ]);
  if (rare.has(reason)) return true;
  return !isLlmPrimaryDelivery(req);
}

export function llmPrimaryIdleRouting(req) {
  if (!isLlmPrimaryDelivery(req)) return null;
  const env = String(process.env.MAESTRO_IDLE_ROUTE_LLM ?? '').trim().toLowerCase();
  if (env === 'false' || env === '0') return false;
  if (env === 'true' || env === '1') return true;
  return true;
}
