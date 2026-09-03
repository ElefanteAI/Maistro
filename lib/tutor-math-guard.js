import { evaluateTutorClaims } from './tutor-claim-guard.js';
import { shouldPreferComputeNudge } from './step-templates.js';

export function tutorTeachesCubicVolume(text) {
  const re = /\b\d*\s*x\s*(?:\^3|³|\*\*3)\b/gi;
  for (const match of String(text || '').matchAll(re)) {
    const before = String(text).slice(Math.max(0, match.index - 24), match.index).toLowerCase();
    if (/\b(not|no|isn'?t|instead|rather than|unlike|avoid|wrong|degree)\s*$/.test(before)) continue;
    return true;
  }
  return false;
}
const VOLUME_THREE_FACTOR = /(?:base\s+area|aire\s+(?:de\s+la\s+)?base).{0,80}(?:\d|x|\().{0,20}(?:×|\*|x).{0,20}(?:\d|x|\().{0,20}(?:×|\*|x)/i;
const SURFACE_AREA_FORMULA_RE = /\bsurface\s+(?:total\s+)?area|2\s*[×*]?\s*\(\s*base\s+area\s*\)|2\s*[\(×*·]?\s*base\s+area\s*\+|base\s+perimeter|périmètre.*hauteur|perimeter.*height/i;

function teachesSurfaceAreaFormula(text) {
  const raw = String(text || '').toLowerCase();
  return /\bsurface\s+area\b|\baire\s+totale\b/.test(raw)
    && /\bbase\s+area\b|\baire\s+(?:de\s+la\s+)?base\b/.test(raw)
    && /\bbase\s+perimeter\b|\bperimeter\b/.test(raw);
}
const TEMPLATE_EMPTY = /\b(?:perimeter|périmètre)\s*=\s*2\s*\+\s*2\b/i;
const POLICY_REFUSAL = /\b(cannot create content|includes profanity|content policy|inappropriate language)\b/i;
const STUDENT_CONTRACT_FORBIDDEN = /\b(?:concept|unlocked|lit|blocked|active_step|step_id|pedagogy_source|graph-advanced|progress_ack|guard\s+codes?|guard_reject|maestro\s+guard)\b|mastered\s+all|unlocked\s+all/i;
const STUDENT_CONTRACT_GENERIC = /\bnext focus\b|let'?s?\s+move on|good job on that/i;
const ARITHMETIC_CLAIM = /\b(\d+(?:[.,]\d+)?)\s*([÷/x×+\-])\s*(\d+(?:[.,]\d+)?)\s*(?:=|≈)\s*(\d+(?:[.,]\d+)?)\b/gi;
const DIVISION_WORD_CLAIM = /\b(?:dividing|divide)\s+(\d+(?:[.,]\d+)?)\s+by\s+(\d+(?:[.,]\d+)?)[^.!?]{0,80}?\b(?:is|equals?|gives?|makes?|=)\s+(?:indeed\s+)?(\d+(?:[.,]\d+)?)\b/gi;
const NUMERIC_COMPLETION_REQUEST = /\b(?:what (?:numeric(?:al)? |decimal )?(?:number|value) (?:do|did|will|would|can|should) (?:you )?(?:get|obtain|find)|what does.{0,40}equal|how (?:long|large|much) (?:is|are)|(?:compute|calculate|evaluate|work out) (?:it|this|that|the (?:numeric(?:al)? |decimal )?(?:value|result))|quelle? valeur num[ée]rique.{0,30}(?:obtiens|obtenez|trouves?|trouvez)|quel nombre.{0,30}(?:obtiens|obtenez|trouves?|trouvez))\b/i;

function toNumber(value) {
  return Number(String(value || '').replace(',', '.'));
}

export function hasFalseArithmetic(text) {
  const normalized = String(text || '').replace(/\*\*/g, '');
  for (const match of normalized.matchAll(ARITHMETIC_CLAIM)) {
    const [, leftRaw, op, rightRaw, answerRaw] = match;
    const left = toNumber(leftRaw);
    const right = toNumber(rightRaw);
    const answer = toNumber(answerRaw);
    if (![left, right, answer].every(Number.isFinite)) continue;
    const computed = op === '+' ? left + right
      : op === '-' ? left - right
        : op === '÷' || op === '/' ? left / right
          : left * right;
    if (Number.isFinite(computed) && Math.abs(computed - answer) > 0.01) return true;
  }
  for (const match of normalized.matchAll(DIVISION_WORD_CLAIM)) {
    const [, leftRaw, rightRaw, answerRaw] = match;
    const left = toNumber(leftRaw);
    const right = toNumber(rightRaw);
    const answer = toNumber(answerRaw);
    const computed = left / right;
    if ([left, right, answer, computed].every(Number.isFinite) && Math.abs(computed - answer) > 0.01) return true;
  }
  return false;
}

export function evaluateTutorReply(text, {
  cart,
  activeStepId,
  session,
  studentMessage,
  requireActiveQuestion = false,
  locale = 'en',
  enforcePromptFocus = true,
} = {}) {
  const raw = String(text || '');
  const failures = [];

  if (POLICY_REFUSAL.test(raw)) {
    failures.push({ code: 'policy_refusal', severity: 'critical' });
  }

  if (TEMPLATE_EMPTY.test(raw)) {
    failures.push({ code: 'template_empty', severity: 'high' });
  }
  if (STUDENT_CONTRACT_FORBIDDEN.test(raw)) {
    failures.push({ code: 'student_contract_internal_language', severity: 'critical' });
  }
  if (STUDENT_CONTRACT_GENERIC.test(raw)) {
    failures.push({ code: 'student_contract_generic_fallback', severity: 'high' });
  }
  if (requireActiveQuestion && !/[?？]/.test(raw)) {
    failures.push({ code: 'premastery_reply_without_question', severity: 'critical' });
  }
  if (hasFalseArithmetic(raw)) {
    failures.push({ code: 'student_contract_bad_arithmetic', severity: 'critical' });
  }

  const activeConcept = cart?.concepts?.[activeStepId];
  if (
    shouldPreferComputeNudge(activeConcept, studentMessage, cart, activeStepId)
    && !NUMERIC_COMPLETION_REQUEST.test(raw)
  ) {
    failures.push({ code: 'numeric_completion_prompt_required', severity: 'critical' });
  }

  const qType = String(cart?.question_type || '').toLowerCase();
  const isGeometry = qType === 'geometry';
  const isSurfaceAreaStep = /base.?area|aire.*base|surface.?area|aire.?totale/i.test(activeStepId || '')
    || /base.?area|aire.*base/i.test(raw);

  if (isGeometry && isSurfaceAreaStep && tutorTeachesCubicVolume(raw)) {
    failures.push({ code: 'answer_shape_degree_mismatch', severity: 'critical' });
  }

  if (isGeometry && VOLUME_THREE_FACTOR.test(raw) && !SURFACE_AREA_FORMULA_RE.test(raw) && !teachesSurfaceAreaFormula(raw)) {
    failures.push({ code: 'volume_as_base_area', severity: 'critical' });
  }

  const claimGuard = evaluateTutorClaims(raw, {
    cart,
    activeStepId,
    session,
    studentMessage,
    locale,
    enforcePromptFocus,
  });
  if (!claimGuard.allow) {
    failures.push(...claimGuard.failures);
  }

  return {
    allow: failures.length === 0,
    failures,
  };
}
