import { evaluateTutorReply } from './tutor-math-guard.js';

const INTERNAL_LEAK_RE = /\b(BLOCKED|UNLIT|LIT|concept_eval)\b/i;
const RUBRIC_DESC_RE = /\b(understands we need|comprend que nous devons|matches \d|correspond à)\b/i;
const POLICY_REFUSAL_RE = /\b(cannot create content|includes profanity|content policy)\b/i;
const EPISTEMIC_STUDENT_RE = /\b(none\b|none of (the|these)|not in (the )?(list|options?)|no option|doesn'?t match)\b/i;
const DISTRESS_ONLY_STUDENT_RE = /\b(fuck|shit|wtf|tabarnak|crisse)\b/i;
const EPISTEMIC_WITH_PROFANITY_RE = /\b(you fucked up|you(?:'re| are) (wrong|teaching the wrong))\b/i;
const DIAGNOSTIC_CHECK_ACK_RE = /\bcorrectly checked\b/i;

export function evaluateCoherence({ log = [], cartridge = null, summary = {} } = {}) {
  const hardFails = [];
  const conceptIds = cartridge?.concept_order || Object.keys(cartridge?.concepts || {});
  const tutorTurns = (log || []).filter(e => e.role === 'tutor' || e.role === 'assistant');

  for (const [i, entry] of tutorTurns.entries()) {
    const text = String(entry.content || '');
    if (INTERNAL_LEAK_RE.test(text)) {
      hardFails.push({ code: 'internal_leak', turn: i, sample: text.slice(0, 120) });
    }
    if (RUBRIC_DESC_RE.test(text)) {
      hardFails.push({ code: 'rubric_description_leak', turn: i, sample: text.slice(0, 120) });
    }
    for (const id of conceptIds) {
      if (text.includes(id) && id.length > 8) {
        hardFails.push({ code: 'concept_id_leak', turn: i, concept_id: id });
      }
    }
    if (POLICY_REFUSAL_RE.test(text)) {
      hardFails.push({ code: 'distress_policy_refusal', turn: i });
    }
    if (cartridge) {
      const activeId = entry.coherence?.post_active_step_id
        || entry.coherence?.coached_step_id
        || conceptIds.find(id => entry.concept_states?.[id] === 'BLOCKED')
        || conceptIds[0];
      const guard = evaluateTutorReply(text, { cart: cartridge, activeStepId: activeId, locale: 'en' });
      for (const failure of guard.failures || []) {
        hardFails.push({ code: failure.code, turn: i, concept_id: failure.concept_id || null });
      }
    }
  }

  const EPISTEMIC_REPAIR_RE = /(good catch|verify|givens|volume|aire|surface|face|base|quadratic|x²|x\^2|step|formula)/i;
  const entries = log || [];
  const studentTurns = entries.filter(e => e.role === 'student' || e.role === 'user');
  for (let i = 0; i < studentTurns.length; i++) {
    const st = String(studentTurns[i].content || '');
    const entryIdx = entries.indexOf(studentTurns[i]);
    const nextTutor = entries.slice(entryIdx + 1).find(e => e.role === 'tutor' || e.role === 'assistant');
    const reply = nextTutor ? String(nextTutor.content || '') : '';

    if (EPISTEMIC_STUDENT_RE.test(st)) {
      if (reply && !EPISTEMIC_REPAIR_RE.test(reply)) {
        hardFails.push({ code: 'epistemic_repair_missing', turn: i });
      }
    }
    if (EPISTEMIC_WITH_PROFANITY_RE.test(st)) {
      if (reply && !EPISTEMIC_REPAIR_RE.test(reply)) {
        hardFails.push({ code: 'epistemic_repair_missing', turn: i });
      }
    } else if (DISTRESS_ONLY_STUDENT_RE.test(st)) {
      if (POLICY_REFUSAL_RE.test(reply)) {
        hardFails.push({ code: 'distress_policy_refusal', turn: i });
      }
    }
  }

  for (const entry of log || []) {
    if (entry.coherence?.progress_reply_aligned === false && !DIAGNOSTIC_CHECK_ACK_RE.test(String(entry.content || ''))) {
      hardFails.push({ code: 'progress_reply_desync', turn: entry.turn });
    }
  }

  if (!summary.completed && summary.final_lit >= Math.max(3, (cartridge?.concept_order?.length || 5) - 1)) {
    hardFails.push({ code: 'progress_honesty_incomplete_high_lit', final_lit: summary.final_lit });
  }

  return {
    pass: hardFails.length === 0,
    hard_fails: hardFails,
    fail_count: hardFails.length,
  };
}
