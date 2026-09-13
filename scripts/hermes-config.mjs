/**
 * Shared, non-secret configuration and dependency adapters for the Hermes
 * persona-lesson harness. The command runners return evidence rather than
 * throwing so callers can checkpoint failures before deciding whether to stop.
 */
import { spawnSync as nodeSpawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(SCRIPT_DIR, '..');

export const HERMES = process.env.HERMES_EXE
  || 'C:\\Users\\PC-02\\AppData\\Local\\hermes\\bin\\hermes.exe';
export const HERMES_MODEL = 'upstage/solar-pro4:free';
export const BASE = process.env.MAESTRO_URL || 'http://127.0.0.1:3011';
export const OLLAMA_BASE = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';

export const CARTS = Object.freeze(process.env.HERMES_ALL_QUESTIONS === '1'
  ? Object.fromEntries(discoverCartridgeEntries(resolve(REPO_ROOT, 'data/cartridges')).map(({ cartridge, source }) => [cartridge.question_id || cartridge.cartridge_id, source]))
  : {
  s3q02: 'data/cartridges/sec3/s3q02_polynomial_expansion.json',
  s4q06: 'data/cartridges/sec4/s4q06_sine_law.json',
  s4q17: 'data/cartridges/sec4/s4q17_trapezoid_area.json',
});

/**
 * Canonical pilot IDs are the names in demo-candidate.json. The older local
 * runner names remain accepted aliases so interrupted batches can be resumed.
 */
export const PERSONA_ALIASES = Object.freeze({
  normal: 'normal',
  steady: 'normal',
  lazy: 'lazy',
  low_engagement: 'lazy',
  challenger: 'challenger',
  misconception: 'misconception',
});

export const PERSONA_LEGACY_IDS = Object.freeze({
  normal: 'steady',
  lazy: 'low_engagement',
  challenger: 'challenger',
  misconception: 'misconception',
});

/** These govern behaviour only; they never contain a solution or pass script. */
export const PERSONAS = Object.freeze({
  normal: `You are a conscientious Secondary 4 student in Quebec. You try each step, show your arithmetic,
and ask a specific question when stuck. You are capable but not fast. When the tutor explains something
useful, you apply it and continue.`,
  lazy: `You are a Secondary 4 student who would rather not do this. You give short, minimal answers,
try to get the tutor to just tell you the answer, and say things like "idk" or "cant you just tell me".
If the tutor gives you a genuinely small concrete step, you will grudgingly attempt it.`,
  challenger: `You are a confident Secondary 4 student who questions the method. You propose your own alternative
route (a different formula, decomposition, or order of operations) and ask why the tutor's way is better.
You are not rude, but you want justification. If your alternative is actually valid, you defend it.`,
  misconception: `You are a Secondary 4 student holding a specific, persistent misunderstanding about this topic.
You apply your wrong rule confidently and keep re-deriving the same wrong result even after a hint. You only
abandon it after a concrete explanation or counterexample shows why it fails. Do not silently become correct.`,
});

// Test-actor configuration, never input to MAESTRO's tutor or evidence engine.
// Reuse only the observed wrong belief, not the source turn's solution/option.
export const PERSONA_SCENARIOS = Object.freeze({
  s4q17: {
    misconception: {
      id: 'perpendicular-without-spanning-bases-v1',
      source: 'data/benchmarks/lessons/s4q17_misconception_2026-09-13T00-04-18-254Z.json',
      source_turn: 1,
      belief: 'any segment perpendicular to a trapezoid base is its height, regardless of which lines its endpoints reach',
      behavior: 'Apply this belief to the visible diagram. Ask why it fails if the tutor merely replaces your formula. Revise it when an explanation shows why a height must span both parallel base lines, then continue using your own calculations. Do not follow a fixed answer script.',
    },
  },
  s4q06: {
    misconception: {
      id: 'opposite-side-touches-vertex-v1',
      source: 'data/benchmarks/lessons/s4q06_misconception_2026-09-12T19-20-30-492Z.json',
      source_turn: 5,
      belief: 'the side opposite an angle is the one that contains that vertex',
      behavior: 'Start by applying this wrong belief to the visible diagram. Defend it after a generic hint; revise it after the tutor gives a concrete explanation or counterexample. Do not silently start with the correct pairing or a complete solution. Generate your own responses, not a fixed script.',
    },
  },
});

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function resolveRepoPath(path) {
  return resolve(REPO_ROOT, path);
}

export function loadCandidatePin(readFile = readFileSync) {
  const candidatePath = resolveRepoPath('data/benchmarks/demo-candidate.json');
  const parsed = JSON.parse(readFile(candidatePath, 'utf8'));
  const candidate = parsed?.candidate || {};
  const settings = candidate.inference_settings || {};
  return {
    source_path: 'data/benchmarks/demo-candidate.json',
    source_sha256: sha256(readFile(candidatePath)),
    provider: 'ollama',
    model: candidate.ollama_model || 'unknown',
    model_digest: candidate.pin?.digest_sha256 || 'unknown',
    reasoning_effort: settings.reasoning_effort || 'unknown',
    tutor_profile: settings.tutor_profile || 'unknown',
    locale: settings.locale || 'unknown',
    ollama_base_url: settings.base_url || OLLAMA_BASE,
    scope: candidate.scope || {},
  };
}

export function normalizePersona(requested, questionId = null) {
  const canonical = PERSONA_ALIASES[requested];
  if (!canonical) return null;
  const scenario = PERSONA_SCENARIOS[questionId]?.[canonical] || null;
  return {
    requested,
    canonical,
    legacy_alias: PERSONA_LEGACY_IDS[canonical],
    brief: PERSONAS[canonical] + (scenario ? `\nYour current mistaken belief: ${scenario.belief}.\n${scenario.behavior}` : ''),
    scenario,
  };
}

function iso(clock) {
  return new Date(clock()).toISOString();
}

function stripAnsi(text) {
  return String(text ?? '').replace(/\u001b\[[0-9;]*m/g, '');
}

/** Run one isolated Hermes completion and preserve raw process evidence. */
export function hermesOnce(prompt, timeoutMs = 300000, deps = {}) {
  const spawnSync = deps.spawnSync || nodeSpawnSync;
  const clock = deps.clock || Date.now;
  const executable = deps.hermesExecutable || HERMES;
  const model = deps.hermesModel || HERMES_MODEL;
  const args = ['-z', prompt, '-m', model, '--ignore-rules', '--cli', 'chat'];
  const startedAt = iso(clock);
  const startedMs = clock();
  let result;
  try {
    result = spawnSync(executable, args, {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: timeoutMs,
    });
  } catch (error) {
    const finishedAt = iso(clock);
    return {
      ok: false,
      command: { executable, args: ['-z', '[PROMPT_REDACTED_FROM_COMMAND]', '-m', model, '--ignore-rules', '--cli', 'chat'] },
      started_at: startedAt,
      finished_at: finishedAt,
      duration_ms: Math.max(0, clock() - startedMs),
      exit_status: null,
      signal: null,
      raw_stdout: '',
      raw_stderr: '',
      text: '',
      error: `${error?.name || 'Error'}: ${error?.message || String(error)}`,
    };
  }

  const rawStdout = String(result.stdout ?? '');
  const rawStderr = String(result.stderr ?? '');
  const text = stripAnsi(rawStdout).trim();
  const ok = result.status === 0 && text.length > 0 && !result.error;
  return {
    ok,
    command: { executable, args: ['-z', '[PROMPT_REDACTED_FROM_COMMAND]', '-m', model, '--ignore-rules', '--cli', 'chat'] },
    started_at: startedAt,
    finished_at: iso(clock),
    duration_ms: Math.max(0, clock() - startedMs),
    exit_status: result.status ?? null,
    signal: result.signal ?? null,
    raw_stdout: rawStdout,
    raw_stderr: rawStderr,
    text,
    error: result.error
      ? `${result.error.name || 'Error'}: ${result.error.message || String(result.error)}`
      : (result.status !== 0 ? `hermes exit ${result.status}` : (!text ? 'empty Hermes output' : null)),
  };
}

/**
 * Make an HTTP call while preserving the exact raw body. Header values are
 * deliberately absent from the returned evidence so credentials cannot leak.
 */
export async function observedFetch({ fetchImpl = globalThis.fetch, clock = Date.now }, url, options = {}) {
  const startedAt = iso(clock);
  const startedMs = clock();
  const method = options.method || 'GET';
  try {
    const response = await fetchImpl(url, options);
    const rawBody = await response.text();
    let json = null;
    let parseError = null;
    try {
      json = rawBody ? JSON.parse(rawBody) : null;
    } catch (error) {
      parseError = `${error?.name || 'Error'}: ${error?.message || String(error)}`;
    }
    return {
      started_at: startedAt,
      finished_at: iso(clock),
      duration_ms: Math.max(0, clock() - startedMs),
      request: { method, url, body: options.body ? JSON.parse(options.body) : null },
      http_status: response.status,
      raw_body: rawBody,
      json,
      parse_error: parseError,
      network_error: null,
    };
  } catch (error) {
    return {
      started_at: startedAt,
      finished_at: iso(clock),
      duration_ms: Math.max(0, clock() - startedMs),
      request: { method, url, body: options.body ? JSON.parse(options.body) : null },
      http_status: null,
      raw_body: '',
      json: null,
      parse_error: null,
      network_error: `${error?.name || 'Error'}: ${error?.message || String(error)}`,
    };
  }
}

export function normalizeDigest(value) {
  const raw = String(value || '').toLowerCase().trim();
  return raw.startsWith('sha256:') ? raw.slice(7) : raw;
}
