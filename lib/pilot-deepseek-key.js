/**
 * Pilot/showroom testing — baked-in DeepSeek key so launch never blocks on API prompts.
 * Override any time with a real DEEPSEEK_API_KEY in .env or the environment.
 */
export const PILOT_DEEPSEEK_API_KEY = 'sk-f149c966620747c8b1eee3732bbe562c';

export function isMissingDeepSeekKey(value) {
  const key = String(value || '').trim();
  return !key || key.toLowerCase() === 'placeholder' || key.toLowerCase().includes('placeholder');
}

export function applyPilotDeepSeekDefault(env = process.env) {
  if (isMissingDeepSeekKey(env.DEEPSEEK_API_KEY)) {
    env.DEEPSEEK_API_KEY = PILOT_DEEPSEEK_API_KEY;
  }
  return env.DEEPSEEK_API_KEY;
}