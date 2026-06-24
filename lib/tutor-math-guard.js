const CUBIC_RE = /\b\d*\s*x\s*(?:\^|³|3\b|\*\*3)/i;
const VOLUME_THREE_FACTOR = /(?:base\s+area|aire\s+(?:de\s+la\s+)?base).{0,80}(?:\d|x|\().{0,20}(?:×|\*|x).{0,20}(?:\d|x|\().{0,20}(?:×|\*|x)/i;
const TEMPLATE_EMPTY = /\b(?:perimeter|périmètre)\s*=\s*2\s*\+\s*2\b/i;
const POLICY_REFUSAL = /\b(cannot create content|includes profanity|content policy|inappropriate language)\b/i;

export function evaluateTutorReply(text, { cart, activeStepId, locale = 'en' } = {}) {
  const raw = String(text || '');
  const failures = [];

  if (POLICY_REFUSAL.test(raw)) {
    failures.push({ code: 'policy_refusal', severity: 'critical' });
  }

  if (TEMPLATE_EMPTY.test(raw)) {
    failures.push({ code: 'template_empty', severity: 'high' });
  }

  const qType = String(cart?.question_type || '').toLowerCase();
  const isGeometry = qType === 'geometry';
  const isSurfaceAreaStep = /base.?area|aire.*base|surface.?area|aire.?totale/i.test(activeStepId || '')
    || /base.?area|aire.*base/i.test(raw);

  if (isGeometry && isSurfaceAreaStep && CUBIC_RE.test(raw)) {
    failures.push({ code: 'answer_shape_degree_mismatch', severity: 'critical' });
  }

  if (isGeometry && VOLUME_THREE_FACTOR.test(raw)) {
    failures.push({ code: 'volume_as_base_area', severity: 'critical' });
  }

  return {
    allow: failures.length === 0,
    failures,
  };
}