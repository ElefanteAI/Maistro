// ── Student Simulator Engine ─────────────────────────────────
// Plays as a student persona against the MAESTRO tutor API.
// Uses cloud/dev LLM providers (Grok / DeepSeek / OpenAI) to generate
// student responses shaped by persona system prompts.

import 'dotenv/config';

import OpenAI from 'openai';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { personas } from './personas.js';
import { normalizeTokenUsage, summarizeTokenUsage } from '../lib/usage.js';
import { turnHasCognitiveProgress } from '../lib/session-metrics.js';

// ── LLM Client ──────────────────────────────────────────────
// Synthetic students must stay on capable cloud/dev models. Ollama/local
// models are tutor-under-test only, never student persona providers.
export const STUDENT_PROVIDERS = ['xai', 'deepseek', 'openai'];
const DEFAULT_STALE_LIMIT = 10;
const DEFAULT_STUDENT_LLM_TIMEOUT_MS = 120000;
const DEFAULT_STUDENT_MAX_RETRIES = 2;
const DEFAULT_STUDENT_APP_RETRIES = 3;
const DEFAULT_MAESTRO_REQUEST_TIMEOUT_MS = 900000;
const RETRYABLE_STUDENT_ERROR_RE = /connection error|premature close|etimedout|econnreset|socket hang up|fetch failed|network|timeout/i;

function resolveStaleLimit(maxTurns) {
  const configured = Number.parseInt(process.env.STUDENT_ENGINE_STALE_LIMIT || '', 10);
  const candidate = Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_STALE_LIMIT;
  return Math.min(maxTurns, Math.max(1, candidate));
}

function positiveIntegerEnv(name) {
  const raw = process.env[name];
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function nonNegativeIntegerEnv(name) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function studentProviderTimeoutEnv(provider) {
  return `STUDENT_ENGINE_${String(provider || '').toUpperCase()}_TIMEOUT_MS`;
}

function studentRequestOptions(provider) {
  const timeout = positiveIntegerEnv(studentProviderTimeoutEnv(provider))
    || positiveIntegerEnv('STUDENT_ENGINE_LLM_TIMEOUT_MS')
    || DEFAULT_STUDENT_LLM_TIMEOUT_MS;
  const maxRetries = nonNegativeIntegerEnv('STUDENT_ENGINE_MAX_RETRIES') ?? DEFAULT_STUDENT_MAX_RETRIES;
  return { timeout, maxRetries };
}

function studentAppRetryAttempts() {
  const configured = nonNegativeIntegerEnv('STUDENT_ENGINE_APP_RETRIES');
  return (configured ?? DEFAULT_STUDENT_APP_RETRIES) + 1;
}

function studentRetryBaseDelayMs() {
  return positiveIntegerEnv('STUDENT_ENGINE_RETRY_BASE_MS') || 500;
}

export function maestroRequestTimeoutMs(value = process.env.STUDENT_ENGINE_MAESTRO_TIMEOUT_MS) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAESTRO_REQUEST_TIMEOUT_MS;
}

function isRetryableStudentProviderError(err) {
  const msg = String(err?.message || err || '');
  return RETRYABLE_STUDENT_ERROR_RE.test(msg);
}

function classifySimulatorError(err) {
  const message = String(err?.message || err || '');
  if (message.startsWith('MAESTRO ')) {
    return { error_source: 'maestro_tutor', error_kind: 'runtime' };
  }
  if (message.startsWith('STUDENT_PROVIDER ')) {
    return { error_source: 'student_provider', error_kind: 'runtime' };
  }
  if (isRetryableStudentProviderError(err)) {
    return { error_source: 'student_provider', error_kind: 'runtime' };
  }
  return { error_source: 'simulator', error_kind: 'runtime' };
}

export function studentProviderRuntimeError(provider, err) {
  const message = String(err?.message || err || 'Unknown student-provider error');
  return new Error(`STUDENT_PROVIDER ${provider}: ${message}`, { cause: err });
}

export function attachPartialRunState(err, log, runMeta) {
  const error = err instanceof Error ? err : new Error(String(err || 'Unknown simulator error'));
  error.partialLog = Array.isArray(log) ? [...log] : [];
  error.partialRunMeta = { ...(runMeta || {}) };
  return error;
}

export function buildRuntimeErrorResult(err, baseSummary = {}) {
  const log = Array.isArray(err?.partialLog) ? err.partialLog : [];
  const runMeta = err?.partialRunMeta || {};
  const latestTutor = [...log].reverse().find(entry => entry?.role === 'tutor') || {};
  const finalConceptStates = latestTutor.concept_states || null;
  const finalLit = Number(latestTutor.lit_count ?? 0);
  const totalConcepts = Number(
    latestTutor.total_concepts
    ?? runMeta.total_concepts
    ?? baseSummary.total_concepts
    ?? 0,
  );
  const turnsUsed = log.filter(entry => entry?.role === 'student').length;
  return {
    summary: {
      ...baseSummary,
      ...runMeta,
      completed: false,
      error: String(err?.message || err || 'Unknown simulator error'),
      ...classifySimulatorError(err),
      session_id: runMeta.session_id || baseSummary.session_id || null,
      turns_used: turnsUsed,
      final_lit: finalLit,
      total_concepts: totalConcepts,
      completion_rate: totalConcepts ? Math.round((finalLit / totalConcepts) * 100) : 0,
      final_concept_states: finalConceptStates,
      usage: {
        tutor: summarizeTokenUsage(log.filter(entry => entry.role === 'tutor').map(entry => entry.usage)),
        student: summarizeTokenUsage(log.filter(entry => entry.role === 'student').map(entry => entry.usage)),
        total: summarizeTokenUsage(log.map(entry => entry.usage)),
      },
    },
    log,
  };
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function withStudentLLMRetry(fn) {
  const maxAttempts = studentAppRetryAttempts();
  const baseDelayMs = studentRetryBaseDelayMs();
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxAttempts || !isRetryableStudentProviderError(err)) throw err;
      const delay = baseDelayMs * (2 ** (attempt - 1)) * (0.75 + Math.random() * 0.5);
      await sleep(delay);
    }
  }
  throw lastErr;
}

const grok = new OpenAI({
  apiKey: process.env.XAI_API_KEY || 'missing',
  baseURL: process.env.XAI_BASE_URL || 'https://api.x.ai/v1',
});
const GROK_MODEL = process.env.XAI_MODEL || 'grok-4.20-0309-non-reasoning';
const XAI_REASONING_EFFORT = process.env.XAI_REASONING_EFFORT || 'none';
const HAS_GROK = Boolean(
  process.env.XAI_API_KEY && !process.env.XAI_API_KEY.includes('placeholder')
);

const DEEPSEEK_ALLOWED_MODEL = 'deepseek-v4-flash';
const FORBIDDEN_DEEPSEEK_MODEL_RE = /(pro|reasoner|r1|thinking)/i;
const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || 'missing',
  baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || 'missing',
  baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
});
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-5.4-nano-2026-03-17';
const HAS_OPENAI = Boolean(
  process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('placeholder')
);

function getDeepSeekModel() {
  const model = process.env.DEEPSEEK_MODEL || DEEPSEEK_ALLOWED_MODEL;
  if (model !== DEEPSEEK_ALLOWED_MODEL || FORBIDDEN_DEEPSEEK_MODEL_RE.test(model)) {
    throw new Error(`DeepSeek student simulation only supports ${DEEPSEEK_ALLOWED_MODEL}; never use DeepSeek Pro/thinking/reasoner models.`);
  }
  return model;
}

function getStudentLLM(provider) {
  if (provider === 'deepseek') {
    if (!process.env.DEEPSEEK_API_KEY) throw new Error('DEEPSEEK_API_KEY is required for DeepSeek student simulation.');
    return { client: deepseek, model: getDeepSeekModel() };
  }
  if (provider === 'openai') {
    if (!HAS_OPENAI) throw new Error('OPENAI_API_KEY is required for OpenAI student simulation.');
    return { client: openai, model: OPENAI_MODEL };
  }
  if (provider === 'xai') {
    if (!HAS_GROK) throw new Error('XAI_API_KEY is required for xAI student simulation.');
    return { client: grok, model: GROK_MODEL };
  }
  throw new Error(`Unsupported student provider: ${provider}. Use ${STUDENT_PROVIDERS.join(', ')}.`);
}

function buildStudentCompletionOptions(provider, options) {
  if (provider === 'deepseek') {
    return {
      ...options,
      thinking: { type: 'disabled' },
    };
  }
  if (provider === 'xai' && XAI_REASONING_EFFORT && XAI_REASONING_EFFORT !== 'off') {
    return {
      ...options,
      reasoning_effort: XAI_REASONING_EFFORT,
    };
  }
  return options;
}

// ── MAESTRO API Client ───────────────────────────────────────
const MAESTRO_BASE = process.env.MAESTRO_URL || 'http://localhost:3001';
const SUPPORTED_LOCALES = new Set(['en', 'fr']);

function normalizeLocale(locale) {
  const value = String(locale || 'en').toLowerCase();
  if (!SUPPORTED_LOCALES.has(value)) throw new Error(`Unsupported locale: ${locale}`);
  return value;
}

function withLocale(path, locale) {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}locale=${encodeURIComponent(locale)}`;
}

const SIM_TUTOR_PROFILE = String(process.env.MAESTRO_SIM_TUTOR_PROFILE || process.env.MAESTRO_TUTOR_PROFILE || 'test')
  .trim()
  .toLowerCase();
const SIM_REQUIRE_LLM_TUTOR = !/^(?:0|false|off)$/i.test(String(process.env.MAESTRO_SIM_REQUIRE_LLM_TUTOR ?? 'true'));
const ALLOWED_V7_LOCAL_FALLBACK_SOURCES = new Set(['misconception', 'engagement', 'affect']);
const ALLOWED_V7_LOCAL_FALLBACK_KINDS = new Set(['mastery_close', 'graph_stall_recovery', 'answer_step']);

export function tutorFallbackViolatesV7Contract(chatResult) {
  if (String(chatResult?.mode || '') !== 'local-fallback') return false;
  if (chatResult?.all_lit) return false;
  if (ALLOWED_V7_LOCAL_FALLBACK_KINDS.has(String(chatResult?.kind || ''))) return false;
  return !ALLOWED_V7_LOCAL_FALLBACK_SOURCES.has(String(chatResult?.pedagogy_source || ''));
}

function assertV7TutorPlane(chatResult, { personaId, cartridgeId, turnNumber, sessionId }) {
  if (!SIM_REQUIRE_LLM_TUTOR || !tutorFallbackViolatesV7Contract(chatResult)) return;
  const provider = chatResult?.meta?.tutor_provider || chatResult?.meta?.tutor_provider_required || 'unknown';
  const source = chatResult?.pedagogy_source || 'unknown';
  const failures = Array.isArray(chatResult?.guard_failures) && chatResult.guard_failures.length
    ? ` guard=${chatResult.guard_failures.join(',')}`
    : '';
  const preview = chatResult?.guard_reply_preview
    ? ` preview="${String(chatResult.guard_reply_preview).replace(/"/g, "'")}"`
    : '';
  throw new Error(
    `V7_TUTOR_FALLBACK: ${personaId} ${cartridgeId} turn ${turnNumber} session ${sessionId} `
    + `emitted mode=local-fallback source=${source} provider=${provider}${failures}${preview}; `
    + 'start the tutor LLM or set MAESTRO_SIM_REQUIRE_LLM_TUTOR=false only for explicit fallback probes.',
  );
}

function stripMultipleChoiceFromProblem(problemText) {
  const text = String(problemText || '');
  const cutPatterns = [
    /\n\s*A\)\s*[\s\S]*/i,
    /\n\s*Which of the following[\s\S]*/i,
    /\n\s*Laquelle des propositions[\s\S]*/i,
  ];
  for (const pattern of cutPatterns) {
    if (pattern.test(text)) return text.replace(pattern, '\n\n[Answer choices hidden during simulation.]');
  }
  return text;
}

function maestroHttpRequest(url, options, headers) {
  const target = new URL(url);
  const requestImpl = target.protocol === 'https:' ? httpsRequest : httpRequest;
  const body = options.body == null ? null : String(options.body);
  const timeout = maestroRequestTimeoutMs();
  return new Promise((resolve, reject) => {
    const req = requestImpl(target, {
      method: options.method || 'GET',
      headers: {
        ...headers,
        ...(body == null ? {} : { 'Content-Length': Buffer.byteLength(body) }),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({
        status: Number(res.statusCode || 0),
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.setTimeout(timeout, () => {
      req.destroy(new Error(`request timed out after ${timeout} ms`));
    });
    req.on('error', reject);
    if (body != null) req.write(body);
    req.end();
  });
}

async function maestroFetch(path, options = {}, locale = 'en') {
  const activeLocale = normalizeLocale(locale);
  const url = `${MAESTRO_BASE}${withLocale(path, activeLocale)}`;
  const headers = {
    'Content-Type': 'application/json',
    'Accept-Language': activeLocale,
    'X-Maestro-Response-Plane': 'student',
    'X-Maestro-Test-Insights': '1',
    ...(SIM_TUTOR_PROFILE ? { 'X-Maestro-Tutor-Profile': SIM_TUTOR_PROFILE } : {}),
    ...(options.headers || {}),
  };
  let res;
  try {
    res = await maestroHttpRequest(url, options, headers);
  } catch (err) {
    throw new Error(`MAESTRO ${path} network: ${String(err?.message || err)}`, { cause: err });
  }
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`MAESTRO ${path} ${res.status}: ${res.body}`);
  }
  try {
    return JSON.parse(res.body);
  } catch (err) {
    throw new Error(`MAESTRO ${path} invalid JSON: ${String(err?.message || err)}`, { cause: err });
  }
}

async function maestroStart(cartridgeId, sessionId, locale) {
  return maestroFetch('/api/start', {
    method: 'POST',
    body: JSON.stringify({ cartridge_id: cartridgeId, session_id: sessionId, locale }),
  }, locale);
}

async function maestroChat(cartridgeId, message, sessionId, locale) {
  return maestroFetch('/api/chat', {
    method: 'POST',
    body: JSON.stringify({ cartridge_id: cartridgeId, message, session_id: sessionId, locale }),
  }, locale);
}

async function maestroCartridges(level, locale) {
  return maestroFetch(`/api/cartridges?level=${level}`, {}, locale);
}

async function maestroCartridge(id, locale) {
  return maestroFetch(`/api/cartridge/${encodeURIComponent(id)}`, {}, locale);
}

// ── Student Response Generator ───────────────────────────────

function diagramDescriptionForPrompt(cartridge) {
  const description = cartridge?.diagram?.description;
  if (typeof description === 'string') {
    return description.trim();
  }
  if (description && typeof description === 'object') {
    return String(description.en || description.fr || '').trim();
  }
  return '';
}

function buildStudentSystemPrompt(persona, cartridge, turnNumber, conceptStates, litCount, totalConcepts, locale = 'en') {
  const p = personas[persona];
  const diagramDescription = diagramDescriptionForPrompt(cartridge);
  const cs = conceptStates || {};
  const blockedConcepts = Object.entries(cs)
    .filter(([, s]) => s === 'BLOCKED')
    .map(([id]) => id);
  const litConcepts = Object.entries(cs)
    .filter(([, s]) => s === 'LIT')
    .map(([id]) => id);

  // Dynamic behavior modifiers based on turn number and persona traits
  let phaseBehavior = '';
  const ratio = litCount / totalConcepts;

  if (turnNumber <= 2) {
    phaseBehavior = `You just started this problem. React to the tutor's opening naturally.`;
  } else if (ratio < 0.3) {
    phaseBehavior = `You're in the early phase. You're still figuring out the problem.`;
    if (turnNumber > p.traits.frustration_threshold) {
      phaseBehavior += ` You're getting frustrated — this is taking a while.`;
    }
  } else if (ratio < 0.7) {
    phaseBehavior = `You're making progress (${litCount}/${totalConcepts} concepts). Things are starting to click.`;
    if (Math.random() < p.traits.curiosity) {
      phaseBehavior += ` You feel a spark of interest — ask a deeper question or try something on your own.`;
    }
  } else {
    phaseBehavior = `You're close to solving it (${litCount}/${totalConcepts}). You can feel the end. Push to finish.`;
    if (Math.random() < 0.4) {
      phaseBehavior += ` You might have a "wow" or "aha" moment here as things come together.`;
    }
  }

  // Attention drift for low attention span
  if (turnNumber > p.traits.attention_span && Math.random() > p.traits.effort_level) {
    phaseBehavior += `\nYour attention is drifting. You might give a short/disengaged answer or ask to move on.`;
  }

  // Occasional careless error injection
  let errorDirective = '';
  if (Math.random() > p.traits.accuracy_base) {
    errorDirective = `\n\n## THIS TURN: MAKE A REALISTIC MISTAKE
Make a common student error this turn. Examples:
- Confuse two similar concepts (mode vs median, range vs IQR)
- Arithmetic slip (add wrong, forget a negative)
- Apply the right idea to the wrong numbers
- Skip a step and get the wrong result
The mistake must be BELIEVABLE — something a real student would do.`;
  }

  const localeDirective = locale === 'fr'
    ? `\n## LANGUAGE\nRespond only in Quebec French. Use decimal commas when writing decimal numbers. Do not mix English into the student response.`
    : `\n## LANGUAGE\nRespond only in English.`;

  return `${p.system_prompt}

## CURRENT PROBLEM
${stripMultipleChoiceFromProblem(cartridge.problem_text)}
${diagramDescription ? `\n## DIAGRAM DESCRIPTION\n${diagramDescription}` : ''}

## YOUR PROGRESS
Turn: ${turnNumber}
Concepts mastered: ${litCount}/${totalConcepts}
${litConcepts.length ? `You've figured out: ${litConcepts.join(', ')}` : 'You haven\'t mastered anything yet.'}
${blockedConcepts.length ? `The tutor is currently guiding you toward: ${blockedConcepts.join(', ')}` : ''}

## PHASE
${phaseBehavior}
${errorDirective}
${localeDirective}

## OUTPUT FORMAT
Respond ONLY as ${p.name} would.
- No narration, no stage directions, no meta-commentary.
- Just the student's actual words, as if typed in a chat window.
- Keep it to 1–4 sentences max (adjust per your personality).`;
}

async function generateStudentResponse(persona, cartridge, conversationHistory, turnNumber, conceptStates, litCount, totalConcepts, provider, locale) {
  const systemPrompt = buildStudentSystemPrompt(
    persona, cartridge, turnNumber, conceptStates, litCount, totalConcepts, locale
  );

  // Flip roles: in the student's LLM context, tutor messages are "user" input
  // and student messages are "assistant" output (the student is the assistant here)
  const flippedHistory = conversationHistory.map(msg => ({
    role: msg.role === 'assistant' ? 'user' : 'assistant',
    content: msg.content,
  }));

  const messages = [
    { role: 'system', content: systemPrompt },
    ...flippedHistory,
  ];

  try {
    const { client, model } = getStudentLLM(provider);
    const completion = await withStudentLLMRetry(() => client.chat.completions.create(
      buildStudentCompletionOptions(provider, {
        model,
        messages,
        temperature: 0.8,
        max_tokens: 200,
      }),
      studentRequestOptions(provider),
    ));

    let response = completion.choices[0]?.message?.content || 'idk';
    const usage = normalizeTokenUsage(completion.usage, {
      provider,
      model,
      source: 'synthetic_student',
    });

    // Strip any thinking tags from models that expose them
    response = response.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

    return { response, usage };
  } catch (e) {
    throw studentProviderRuntimeError(provider, e);
  }
}

// ── Main Simulation Loop ─────────────────────────────────────

export async function runSimulation({
  personaId,
  cartridgeId,
  maxTurns = 30,
  provider = 'xai',
  locale = 'en',
  verbose = true,
  sessionId = null,
  trial = 1,
  trialCount = 1,
  jobIndex = null,
  onRunStart = null,
  onLogEntry = null,
}) {
  locale = normalizeLocale(locale);
  const persona = personas[personaId];
  if (!persona) throw new Error(`Unknown persona: ${personaId}`);

  // Generate unique session to avoid collisions
  const nonce = Math.random().toString(36).slice(2, 8);
  sessionId = sessionId || `sim-${personaId}-${cartridgeId}-${locale}-t${trial}-${Date.now()}-${nonce}`;

  const runMeta = {
    job_index: jobIndex,
    persona: personaId,
    cartridge_id: cartridgeId,
    trial,
    trial_count: trialCount,
    max_turns: maxTurns,
    provider,
    locale,
    session_id: sessionId,
  };

  const log = [];
  const logEntry = async (role, content, meta = {}) => {
    const entry = { turn: log.length, role, content, timestamp: new Date().toISOString(), ...meta };
    log.push(entry);
    if (onLogEntry) await onLogEntry({ ...runMeta }, entry);
    return entry;
  };

  // ── Fetch cartridge metadata (safe subset — no answers)
  const cartridge = await maestroCartridge(cartridgeId, locale);
  runMeta.cartridge_title = cartridge.question_title;
  runMeta.total_concepts = cartridge.concept_order.length;
  if (onRunStart) await onRunStart({ ...runMeta });

  if (verbose) {
    console.log('\n' + '═'.repeat(70));
    console.log(`  STUDENT SIMULATION — ${persona.label}`);
    console.log(`  Persona: ${persona.name} | Cartridge: ${cartridge.question_title}`);
    console.log(`  Concepts: ${cartridge.concept_order.length} | Max turns: ${maxTurns}`);
    console.log(`  Provider: ${provider} | Locale: ${locale} | Session: ${sessionId}`);
    if (trialCount > 1) {
      console.log(`  Trial: ${trial}/${trialCount}`);
    }
    if (cartridge.meta?.locale_fallback) {
      console.log(`  Locale fallback: ${cartridge.meta.locale_fallback}`);
    }
    console.log('═'.repeat(70));
  }

  // ── Start the session
  const startResult = await maestroStart(cartridgeId, sessionId, locale);
  await logEntry('tutor', startResult.response, {
    concept_states: startResult.concept_states,
    lit_count: startResult.lit_count,
    total_concepts: startResult.total_concepts,
    usage: startResult.usage || null,
    meta: startResult.meta || null,
  });

  if (verbose) {
    console.log(`\n🎓 TUTOR: ${startResult.response}\n`);
  }

  // Track conversation for LLM context
  const conversationHistory = [
    { role: 'assistant', content: startResult.response },
  ];

  let conceptStates = startResult.concept_states;
  let litCount = startResult.lit_count;
  const totalConcepts = startResult.total_concepts;
  let turnNumber = 1;
  let allLit = false;
  let staleTurns = 0;        // Turns with no concept advancement
  // Abort only after a sustained no-progress streak. Reports still expose stale
  // ratio/streaks, so long scaffolds remain visible without truncating hard paths.
  const STALE_LIMIT = resolveStaleLimit(maxTurns);

  // ── Simulation loop
  while (turnNumber <= maxTurns && !allLit) {
    // Generate student response
    let studentResult;
    try {
      studentResult = await generateStudentResponse(
        personaId, cartridge, conversationHistory, turnNumber,
        conceptStates, litCount, totalConcepts, provider, locale
      );
    } catch (err) {
      throw attachPartialRunState(err, log, runMeta);
    }
    const studentMsg = studentResult.response;

    await logEntry('student', studentMsg, {
      persona: personaId,
      turn: turnNumber,
      lit_before: litCount,
      usage: studentResult.usage || null,
    });

    if (verbose) {
      const emoji = persona.emoji || '📝';
      console.log(`${emoji} ${persona.name.toUpperCase()} [turn ${turnNumber}]: ${studentMsg}`);
    }

    // Send to MAESTRO tutor
    let chatResult;
    try {
      chatResult = await maestroChat(cartridgeId, studentMsg, sessionId, locale);
    } catch (err) {
      throw attachPartialRunState(err, log, runMeta);
    }
    try {
      assertV7TutorPlane(chatResult, { personaId, cartridgeId, turnNumber, sessionId });
    } catch (err) {
      await logEntry('tutor', chatResult.response, {
        concept_states: chatResult.concept_states,
        lit_count: chatResult.lit_count,
        all_lit: chatResult.all_lit,
        mode: chatResult.mode,
        pedagogy_source: chatResult.pedagogy_source,
        usage: chatResult.usage || null,
        runtime_abort: true,
      });
      throw attachPartialRunState(err, log, runMeta);
    }

    // Track concept advancement
    const prevLit = litCount;
    conceptStates = chatResult.concept_states;
    litCount = chatResult.lit_count;
    allLit = chatResult.all_lit;

    const conceptsAdvanced = litCount - prevLit;

    await logEntry('tutor', chatResult.response, {
      concept_states: chatResult.concept_states,
      lit_count: chatResult.lit_count,
      concepts_advanced: conceptsAdvanced,
      mode: chatResult.mode,
      all_lit: chatResult.all_lit,
      usage: chatResult.usage || null,
      analytics: chatResult.analytics || null,
      meta: chatResult.meta || null,
      coherence: chatResult.coherence || null,
      move_class: chatResult.move_class || null,
    });

    if (verbose) {
      if (conceptsAdvanced > 0) {
        console.log(`  💡 +${conceptsAdvanced} concept(s) lit! [${litCount}/${totalConcepts}]`);
      }
      console.log(`🎓 TUTOR: ${chatResult.response}\n`);
    }

    // Stale conversation detection
    if (turnHasCognitiveProgress(chatResult, conceptsAdvanced)) {
      staleTurns = 0;
    } else {
      staleTurns++;
      if (staleTurns >= STALE_LIMIT) {
        if (verbose) {
          console.log(`  ⏹ No concept progress for ${STALE_LIMIT} turns — ending simulation.`);
        }
        break;
      }
    }

    // Update conversation history for student LLM context
    conversationHistory.push({ role: 'user', content: studentMsg });
    conversationHistory.push({ role: 'assistant', content: chatResult.response });

    // Keep conversation window manageable (last 20 messages)
    if (conversationHistory.length > 20) {
      conversationHistory.splice(0, conversationHistory.length - 20);
    }

    turnNumber++;
  }

  // ── Summary
  const summary = {
    job_index: jobIndex,
    persona: personaId,
    persona_name: persona.name,
    cartridge_id: cartridgeId,
    cartridge_title: cartridge.question_title,
    trial,
    trial_count: trialCount,
    completed: allLit,
    stale_exit: staleTurns >= STALE_LIMIT,
    turns_used: turnNumber - 1,
    max_turns: maxTurns,
    final_lit: litCount,
    total_concepts: totalConcepts,
    completion_rate: Math.round((litCount / totalConcepts) * 100),
    final_concept_states: conceptStates,
    session_id: sessionId,
    provider,
    locale,
    locale_fallback: cartridge.meta?.locale_fallback || startResult.meta?.locale_fallback || null,
    usage: {
      tutor: summarizeTokenUsage(log.filter(entry => entry.role === 'tutor').map(entry => entry.usage)),
      student: summarizeTokenUsage(log.filter(entry => entry.role === 'student').map(entry => entry.usage)),
      total: summarizeTokenUsage(log.map(entry => entry.usage)),
    },
  };

  if (verbose) {
    console.log('═'.repeat(70));
    console.log(`  SIMULATION COMPLETE`);
    console.log(`  ${allLit ? '✅ SOLVED' : '❌ DID NOT FINISH'} in ${turnNumber - 1} turns`);
    console.log(`  Concepts: ${litCount}/${totalConcepts} (${summary.completion_rate}%)`);
    console.log('═'.repeat(70));
  }

  return { summary, log };
}

// ── Concurrency Pool ─────────────────────────────────────────
// Runs async tasks with a max concurrency limit.
// Each task is a function that returns a Promise.

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let nextIndex = 0;
  let completed = 0;

  async function worker() {
    while (nextIndex < tasks.length) {
      const idx = nextIndex++;
      results[idx] = await tasks[idx]();
      completed++;
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, tasks.length) },
    () => worker()
  );
  await Promise.allSettled(workers);
  return results;
}

// ── Batch Runner ─────────────────────────────────────────────
// Run all personas against a set of cartridges.
// concurrency=1 → sequential (legacy behavior).
// concurrency>1 → parallel across simulations, sequential within each.

export async function runBatch({
  cartridgeIds,
  personaIds = ['lazy', 'challenger', 'normal'],
  trials = 1,
  maxTurns = 30,
  provider = 'xai',
  locale = 'en',
  verbose = false,
  concurrency = 1,
  onProgress = null,
  onRunStart = null,
  onLogEntry = null,
  onRunComplete = null,
}) {
  locale = normalizeLocale(locale);
  const trialCount = Math.max(1, Number(trials) || 1);
  // Build list of all (trial, persona, cartridge) combinations.
  const jobs = [];
  for (let trial = 1; trial <= trialCount; trial++) {
    for (const cartridgeId of cartridgeIds) {
      for (const personaId of personaIds) {
        jobs.push({ personaId, cartridgeId, trial });
      }
    }
  }

  const total = jobs.length;
  let done = 0;

  // Wrap each job as an async task
  const tasks = jobs.map(({ personaId, cartridgeId, trial }, jobIndex) => async () => {
    if (verbose) {
      const trialLabel = trialCount > 1 ? ` trial ${trial}/${trialCount}` : '';
      console.log(`\n>>> Starting: ${personaId} × ${cartridgeId}${trialLabel}`);
    }
    try {
      const result = await runSimulation({
        personaId,
        cartridgeId,
        maxTurns,
        provider,
        locale,
        verbose,
        trial,
        trialCount,
        jobIndex,
        onRunStart,
        onLogEntry,
      });
      if (onRunComplete) {
        await onRunComplete({
          job_index: jobIndex,
          persona: personaId,
          cartridge_id: cartridgeId,
          trial,
          trial_count: trialCount,
          provider,
          locale,
          session_id: result.summary?.session_id || null,
        }, result);
      }
      done++;
      if (onProgress) onProgress(done, total, personaId, cartridgeId, result.summary, trial);
      return result;
    } catch (err) {
      done++;
      const errResult = buildRuntimeErrorResult(err, {
        job_index: jobIndex,
        persona: personaId,
        cartridge_id: cartridgeId,
        trial,
        trial_count: trialCount,
        max_turns: maxTurns,
        provider,
        locale,
      });
      const errMeta = {
        error_source: errResult.summary.error_source,
        error_kind: errResult.summary.error_kind,
      };
      if (onRunComplete) {
        await onRunComplete({
          job_index: jobIndex,
          persona: personaId,
          cartridge_id: cartridgeId,
          trial,
          trial_count: trialCount,
          provider,
          locale,
          session_id: errResult.summary.session_id,
        }, errResult);
      }
      const sourceLabel = errMeta.error_source === 'student_provider'
        ? `${provider} student API`
        : errMeta.error_source;
      console.error(`ERROR: ${personaId} × ${cartridgeId}: [${sourceLabel}] ${err.message}`);
      if (onProgress) onProgress(done, total, personaId, cartridgeId, errResult.summary, trial);
      return errResult;
    }
  });

  const results = await runPool(tasks, concurrency);
  return results;
}
