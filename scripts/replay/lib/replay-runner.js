import { readFileSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateCoherence } from '../../../lib/coherence-evaluator.js';
import { evaluateTutorReply } from '../../../lib/tutor-math-guard.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPLAY_ROOT = join(__dirname, '..');

export const SHOWCASE_MATRIX = [
  's3q05', 's3q16',
  's4q18', 's4q26',
  's4q09', 's4q06',
  's4q05', 's4q24',
  's4q15', 's3q08',
  's3q01', 's4q08',
  's4q16',
];

export function loadReplayClass(classId) {
  const path = join(REPLAY_ROOT, 'classes', `${classId}.json`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadCartReplay(name) {
  const path = join(REPLAY_ROOT, 'carts', `${name}.json`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function readCartridge(cartId) {
  for (const level of ['sec3', 'sec4']) {
    const dir = join(__dirname, '../../../data/cartridges', level);
    const match = readdirSync(dir).find((f) => f.startsWith(`${cartId}_`));
    if (match) {
      return JSON.parse(readFileSync(join(dir, match), 'utf8'));
    }
  }
  throw new Error(`cartridge not found: ${cartId}`);
}

export function replyFingerprint(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200);
}

export async function maestroFetch(base, path, body, options = {}) {
  const {
    locale = 'en',
    profile = 'production',
    plane = 'student',
    testInsights = false,
    attempt = 0,
  } = options;
  const headers = {
    'Content-Type': 'application/json',
    'Accept-Language': locale,
    'X-Maestro-Response-Plane': plane,
  };
  if (profile === 'production') {
    headers['X-Maestro-Tutor-Profile'] = 'production';
  }
  if (testInsights) {
    headers['X-Maestro-Test-Insights'] = '1';
  }
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`${path} → ${res.status}: ${await res.text()}`);
    }
    return res.json();
  } catch (err) {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      return maestroFetch(base, path, body, { ...options, attempt: attempt + 1 });
    }
    throw err;
  }
}

export async function runStudentScript({
  base,
  cartId,
  sessionId,
  lines,
  warmup = [],
  locale = 'en',
  profile = 'production',
  testInsights = false,
}) {
  const log = [];
  const reasons = [];
  const fingerprints = new Map();
  const turns = [];
  let engagementBeforeTurn5 = 0;
  let lit = 0;
  let warmupLit = 0;
  let activeStep = null;

  const fetchOpts = { locale, profile, testInsights };

  const start = await maestroFetch(base, '/api/start', {
    cartridge_id: cartId,
    session_id: sessionId,
    resume: false,
  }, fetchOpts);

  log.push({ role: 'tutor', content: start.response || '', coherence: start.coherence });
  lit = Number(start.lit_count) || 0;
  activeStep = start.active_step_id || activeStep;

  for (const message of warmup) {
    log.push({ role: 'student', content: message, phase: 'warmup' });
    const chat = await maestroFetch(base, '/api/chat', {
      cartridge_id: cartId,
      session_id: sessionId,
      message,
    }, fetchOpts);
    lit = Number(chat.lit_count) || lit;
    activeStep = chat.active_step_id || activeStep;
    log.push({
      role: 'tutor',
      content: String(chat.response || '').trim(),
      coherence: chat.coherence,
      lit_count: lit,
      phase: 'warmup',
      mode: chat.mode,
      active_step_id: chat.active_step_id,
    });
  }
  warmupLit = lit;

  for (let i = 0; i < lines.length; i++) {
    const message = lines[i];
    log.push({ role: 'student', content: message, turn: i });

    const chat = await maestroFetch(base, '/api/chat', {
      cartridge_id: cartId,
      session_id: sessionId,
      message,
    }, fetchOpts);

    const reply = String(chat.response || '').trim();
    const fp = replyFingerprint(reply);
    fingerprints.set(fp, (fingerprints.get(fp) || 0) + 1);

    if (i < 4 && (chat.mode === 'engagement' || reply.includes('Here are your options'))) {
      engagementBeforeTurn5 += 1;
    }
    if (chat.coherence?.progress_reply_aligned === false) {
      reasons.push(`turn ${i + 1}: progress_reply_desync`);
    }

    lit = Number(chat.lit_count) || lit;
    activeStep = chat.active_step_id || activeStep;
    turns.push({
      turn: i + 1,
      message,
      reply,
      lit,
      active_step_id: chat.active_step_id,
      mode: chat.mode,
      coherence: chat.coherence,
    });
    log.push({
      role: 'tutor',
      content: reply,
      coherence: chat.coherence,
      lit_count: lit,
      turn: i,
      mode: chat.mode,
      active_step_id: chat.active_step_id,
    });
  }

  return {
    log,
    reasons,
    fingerprints,
    engagementBeforeTurn5,
    lit,
    warmupLit,
    activeStep,
    turns,
    lines,
  };
}

export function evaluateReplayDelivery(result, replaySpec, cartridge) {
  const reasons = [...result.reasons];
  const { expect = {} } = replaySpec;

  if (expect.min_warmup_lit != null && result.warmupLit < expect.min_warmup_lit) {
    reasons.push(`warmup_failed: lit ${result.warmupLit} < min ${expect.min_warmup_lit}`);
  }
  if (expect.max_lit != null && result.lit > expect.max_lit) {
    reasons.push(`phantom_advancement: lit ${result.lit} > max ${expect.max_lit}`);
  }
  if (expect.min_lit != null && result.lit < expect.min_lit) {
    reasons.push(`under_advancement: lit ${result.lit} < min ${expect.min_lit}`);
  }

  if (Array.isArray(expect.min_lit_by_turn) && Array.isArray(result.turns)) {
    for (let i = 0; i < expect.min_lit_by_turn.length; i++) {
      const floor = expect.min_lit_by_turn[i];
      const turn = result.turns[i];
      if (floor == null || !turn) continue;
      if (turn.lit < floor) {
        reasons.push(`turn ${i + 1}: lit ${turn.lit} < floor ${floor}`);
      }
    }
  }

  const regressPhrases = expect.no_regress_phrases || [];
  const stuckTurns = new Set(expect.stuck_turns || []);
  for (const turn of result.turns || []) {
    for (const phrase of regressPhrases) {
      if (!turn.reply.includes(phrase)) continue;
      const tag = stuckTurns.has(turn.turn) ? 'stuck_turn' : 'turn';
      reasons.push(`${tag} ${turn.turn}: regressed — "${phrase}"`);
    }
  }

  if (expect.active_step_after && result.activeStep !== expect.active_step_after) {
    reasons.push(`wrong_active_step: ${result.activeStep} expected ${expect.active_step_after}`);
  }

  for (const [fp, count] of result.fingerprints) {
    if (count > (expect.max_repeat ?? 2) && fp.length > 40) {
      reasons.push(`reply_repeated_${count}x: ${fp.slice(0, 60)}…`);
    }
  }

  if (expect.max_consecutive_repeat != null) {
    let lastFp = null;
    let streak = 0;
    for (const turn of result.turns || []) {
      const fp = replyFingerprint(turn.reply);
      if (fp && fp === lastFp && fp.length > 40) {
        streak += 1;
      } else {
        lastFp = fp;
        streak = fp ? 1 : 0;
      }
      if (streak > expect.max_consecutive_repeat) {
        reasons.push(`reply_repeated_consecutively_${streak}x_turn${turn.turn}: ${fp.slice(0, 60)}…`);
      }
    }
  }

  if (result.engagementBeforeTurn5 > (expect.max_engagement_before_turn_5 ?? 0)) {
    reasons.push(`engagement_menu_before_turn_5: ${result.engagementBeforeTurn5}`);
  }

  const coherence = evaluateCoherence({
    log: result.log,
    cartridge,
    summary: { completed: false, final_lit: result.lit },
  });
  for (const fail of coherence.hard_fails || []) {
    reasons.push(`coherence_${fail.code}${fail.turn != null ? `_turn${fail.turn}` : ''}`);
  }

  if (replaySpec.check_tutor_guard) {
    reasons.push(...evaluateTutorGuardOnLog(result.log, cartridge));
  }

  return reasons;
}

export function evaluateTutorGuardOnLog(log, cartridge) {
  const reasons = [];
  for (const entry of log) {
    if (entry.role !== 'tutor' && entry.role !== 'assistant') continue;
    const activeId = entry.coherence?.post_active_step_id
      || entry.active_step_id
      || cartridge.concept_order?.[0];
    const guard = evaluateTutorReply(entry.content, { cart: cartridge, activeStepId: activeId, locale: 'en' });
    if (!guard.allow) {
      for (const f of guard.failures || []) {
        reasons.push(`tutor_guard_${f.code}_turn${entry.turn ?? 'open'}`);
      }
    }
  }
  return reasons;
}
