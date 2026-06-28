import 'dotenv/config';
import { applyPilotDeepSeekDefault } from './lib/pilot-deepseek-key.js';

applyPilotDeepSeekDefault();

import express from 'express';
import cors from 'cors';
import { randomBytes, timingSafeEqual } from 'crypto';
import { mkdir, readdir, readFile, rename, writeFile, stat } from 'fs/promises';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import OpenAI from 'openai';
import {
  resolveLocaleFromRequest,
  unsupportedLocaleFromRequest,
  isSupportedLocale,
  pick,
  pickDeep,
  pickArray,
  localePromptPrefix,
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
} from './lib/i18n.js';
import { normalizeUnicode, keywordMatch, numericValueMatch, leakagePhraseSource, leakagePhraseRegExp, stripInternalTrackerLanguage } from './lib/matching.js';
import {
  conceptHasEvidence,
  downstreamImplicationParentIds,
  findDownstreamProportionSetupConcept,
  findNumericMismatchFeedback,
  isAnswerConceptId,
  classifyMcPolynomialAttempt,
} from './lib/concept-evidence.js';
import { normalizeTokenUsage } from './lib/usage.js';
import {
  buildSessionAnalytics as buildSessionAnalyticsSnapshot,
  buildSessionInsightSnapshot,
  createSessionAnalytics,
  recordConceptLitInsight,
  recordEngagementInsight,
  recordMisconceptionInsight,
  recordScaffoldInsight,
  recordSessionTurn,
} from './lib/session-analytics.js';
import {
  isEngagementAffordance,
  messageWantsGuidedStep,
} from './lib/student-move-classifier.js';
import { shouldRouteToIdleScaffold } from './lib/reply-routing-policy.js';
import {
  idleRouteLLMEnabled,
  recordIdleMessageRepeat,
  isRepeatedTutorReply,
  idleScaffoldTier,
  shouldEscalateIdleToLLM,
} from './lib/scaffold-escalation.js';
import { studentProgressLabel, defaultInputAffordances, humanizeConceptId } from './lib/session-progress.js';
import { buildStudentOpening } from './lib/student-opening.js';
import { buildTutorPrompt } from './lib/tutor-prompt.js';

import {
  buildDistressReply,
  buildDistressScaffoldReply,
  buildEpistemicRepairReply,
  buildMcPickRepair,
  buildQuitClose,
} from './lib/epistemic-repair.js';
import {
  resolveTutorProfile,
  providerForProfile,
  resolveTutorProvider,
  isStudentResponsePlane,
  productionFailClosedEnabled,
  productionTutorUnavailableResponse,
} from './lib/tutor-profile.js';
import { shapeStudentTurnResponse, shapeStudentCartridgeResponse } from './lib/student-api.js';

import { misconceptionPhraseMatches, findVolumeConfusionReply } from './lib/misconception-triggers.js';

import { shapeResponseForPlane } from './lib/turn-bundle.js';
import { runChatTurn } from './lib/session-orchestrator.js';

import { formatInterceptorReply } from './lib/interceptor-reply.js';
import {
  composeTierScaffoldReply,
  gateDeterministicReply,
} from './lib/pedagogy-selector.js';
import {
  shouldPreferCartridgeTemplate,
  buildCartridgeTemplateReply,
  shouldPreferComputeNudge,
  buildProportionComputeNudge,
  hasWrongProportionToolAttempt,
  buildWrongProportionToolReply,
  messageHasProportionForStep,
} from './lib/step-templates.js';
import { isOpeningConcept } from './lib/evidence-hygiene.js';
import { isFactorProductMismatchAttempt } from './lib/step-attempt.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const providerCatalog = require('./data/providers/llm.json');
const packageMeta = require('./package.json');
const app = express();
app.use(cors());
app.use(express.json());

function resolveLocaleOrSend400(req, res) {
  const unsupported = unsupportedLocaleFromRequest(req);
  if (unsupported) {
    res.status(400).json({
      error: 'Unsupported locale',
      locale: unsupported.raw,
      source: unsupported.source,
      supported: SUPPORTED_LOCALES,
    });
    return null;
  }
  return resolveLocaleFromRequest(req);
}

// Kill browser caching for all API routes and static files
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

app.use(express.static(join(__dirname, 'public'), { etag: false, lastModified: false }));
app.use('/images', express.static(join(__dirname, 'data', 'images'), { etag: false }));
app.use('/diagrams', express.static(join(__dirname, 'data', 'diagrams'), { etag: false }));
app.use('/i18n', express.static(join(__dirname, 'data', 'i18n'), { etag: false }));

// Locale catalog endpoint — returns the UI string catalog for the requested locale.
app.get('/api/locale/:locale', async (req, res) => {
  const { locale } = req.params;
  if (!isSupportedLocale(locale)) {
    return res.status(400).json({ error: 'Unsupported locale', supported: SUPPORTED_LOCALES });
  }
  try {
    const raw = await readFile(join(__dirname, 'data', 'i18n', 'ui', `${locale}.json`), 'utf-8');
    res.set('Content-Type', 'application/json; charset=utf-8');
    res.send(raw);
  } catch (e) {
    res.status(500).json({ error: 'Locale catalog read failed', detail: String(e.message) });
  }
});

app.get('/api/locales', (_req, res) => {
  res.json({ supported: SUPPORTED_LOCALES, default: DEFAULT_LOCALE });
});

// ── LLM Providers ────────────────────────────────────────────
const PROVIDER_CONFIG = Object.fromEntries(
  providerCatalog.providers.map(provider => {
    const pattern = provider.key?.pattern ? new RegExp(provider.key.pattern) : null;
    return [provider.id, {
      id: provider.id,
      kind: provider.kind,
      label: provider.label,
      shortLabel: provider.short_label || provider.label,
      icon: provider.icon || '',
      keyEnv: provider.env?.api_key || null,
      modelEnv: provider.env?.model || null,
      baseUrlEnv: provider.env?.base_url || null,
      defaultModel: provider.defaults?.model || '',
      defaultBaseURL: provider.defaults?.base_url || '',
      keyPattern: pattern,
      keyHint: provider.key?.hint || `${provider.label} API key`,
      keyPlaceholder: provider.key?.placeholder || provider.key?.hint || `${provider.label} API key`,
      request: provider.request || {},
      headers: provider.headers || [],
      ui: provider.ui || {},
    }];
  })
);
const PROVIDER_IDS = providerCatalog.providers.map(provider => provider.id);
const CLOUD_PROVIDER_IDS = PROVIDER_IDS.filter(id => PROVIDER_CONFIG[id].kind === 'cloud');
const LOCAL_PROVIDER_ID = PROVIDER_IDS.find(id => PROVIDER_CONFIG[id].kind === 'local') || PROVIDER_IDS[0];
const DEFAULT_PROVIDER_ID = PROVIDER_IDS.includes(providerCatalog.default_provider)
  ? providerCatalog.default_provider
  : LOCAL_PROVIDER_ID;
const DEEPSEEK_ALLOWED_MODEL = 'deepseek-v4-flash';
const FORBIDDEN_DEEPSEEK_MODEL_RE = /\b(pro|reasoner|reasoning|thinking|r1)\b/i;
const warnedForbiddenProviderModels = new Set();
const DEFAULT_LOCAL_LLM_TIMEOUT_MS = 120000;
const DEFAULT_LOCAL_MAX_TOKENS = 360;

function positiveIntegerEnv(name) {
  const raw = process.env[name];
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function providerTimeoutEnv(provider) {
  return `${String(provider || '').toUpperCase()}_TIMEOUT_MS`;
}

function llmRequestOptions(provider) {
  const timeout = positiveIntegerEnv(providerTimeoutEnv(provider))
    || positiveIntegerEnv('MAESTRO_LLM_TIMEOUT_MS')
    || (provider === LOCAL_PROVIDER_ID ? DEFAULT_LOCAL_LLM_TIMEOUT_MS : null);
  const options = {};
  if (timeout) options.timeout = timeout;
  if (provider === LOCAL_PROVIDER_ID) options.maxRetries = 0;
  return Object.keys(options).length ? options : undefined;
}

function localMaxTokens() {
  return positiveIntegerEnv('OLLAMA_MAX_TOKENS')
    || positiveIntegerEnv('MAESTRO_LOCAL_MAX_TOKENS')
    || DEFAULT_LOCAL_MAX_TOKENS;
}

function isPlaceholderKey(value) {
  return !value || value.toLowerCase().includes('placeholder');
}

function isCloudProvider(provider) {
  return PROVIDER_CONFIG[provider]?.kind === 'cloud';
}

function providerModel(provider) {
  const config = PROVIDER_CONFIG[provider];
  const model = process.env[config.modelEnv] || config.defaultModel;
  if (provider === 'deepseek' && (model !== DEEPSEEK_ALLOWED_MODEL || FORBIDDEN_DEEPSEEK_MODEL_RE.test(model))) {
    const warningKey = `${provider}:${model}`;
    if (!warnedForbiddenProviderModels.has(warningKey)) {
      warnedForbiddenProviderModels.add(warningKey);
      console.warn(
        `Ignoring forbidden DeepSeek model "${model}". MAESTRO uses ${DEEPSEEK_ALLOWED_MODEL} only; never use DeepSeek Pro/thinking models.`
      );
    }
    return DEEPSEEK_ALLOWED_MODEL;
  }
  return model;
}

function providerLabel(provider) {
  const config = PROVIDER_CONFIG[provider];
  return `${config.label} (${providerModel(provider)})`;
}

function hasProviderKey(provider) {
  if (!isCloudProvider(provider)) return Boolean(PROVIDER_CONFIG[provider]);
  const config = PROVIDER_CONFIG[provider];
  return !isPlaceholderKey(process.env[config.keyEnv] || '');
}

function validateProviderKey(provider, key) {
  if (!isCloudProvider(provider)) return 'Provider does not use a cloud API key.';
  const config = PROVIDER_CONFIG[provider];
  if (!key || typeof key !== 'string') return `Missing key. Expected ${config.keyHint}.`;
  if (/\s/.test(key) || key.length < 10 || key.length > 500) {
    return `Invalid key format. Expected ${config.keyHint}.`;
  }
  if (config.keyPattern && !config.keyPattern.test(key)) {
    return `Invalid key format. Expected ${config.keyHint}.`;
  }
  return null;
}

function providerDefaultHeaders(provider) {
  const config = PROVIDER_CONFIG[provider];
  const headers = {};
  for (const header of config.headers || []) {
    const envNames = Array.isArray(header.env) ? header.env : [header.env].filter(Boolean);
    let value = '';
    for (const envName of envNames) {
      value = process.env[envName] || '';
      if (value) break;
    }
    if (!value && header.default) value = header.default;
    if (value) headers[header.name] = value;
  }
  return headers;
}

const cloudClients = {};
function createCloudClient(provider) {
  const config = PROVIDER_CONFIG[provider];
  const options = {
    apiKey: process.env[config.keyEnv],
    baseURL: process.env[config.baseUrlEnv] || config.defaultBaseURL,
  };
  const defaultHeaders = providerDefaultHeaders(provider);
  if (Object.keys(defaultHeaders).length > 0) {
    options.defaultHeaders = defaultHeaders;
  }
  return new OpenAI(options);
}

function getCloudClient(provider) {
  if (!cloudClients[provider]) cloudClients[provider] = createCloudClient(provider);
  return cloudClients[provider];
}

const providerRuntime = Object.fromEntries(
  CLOUD_PROVIDER_IDS.map(id => [id, { disabled: false, failCount: 0 }])
);
const CLOUD_FAIL_THRESHOLD = providerCatalog.cloud_failure_threshold || 3;

function isProviderDisabled(provider) {
  return isCloudProvider(provider) && providerRuntime[provider]?.disabled;
}

function isProviderAvailable(provider, ollamaAvailable = true) {
  if (provider === LOCAL_PROVIDER_ID) return ollamaAvailable;
  return isCloudProvider(provider) && hasProviderKey(provider) && !isProviderDisabled(provider);
}

function resetProviderCircuit(provider) {
  if (!isCloudProvider(provider)) return;
  providerRuntime[provider].disabled = false;
  providerRuntime[provider].failCount = 0;
}

function recordProviderSuccess(provider) {
  if (!isCloudProvider(provider)) return;
  providerRuntime[provider].failCount = 0;
}

function recordProviderFailure(provider) {
  if (!isCloudProvider(provider)) return;
  const runtime = providerRuntime[provider];
  runtime.failCount++;
  if (runtime.failCount >= CLOUD_FAIL_THRESHOLD) {
    runtime.disabled = true;
    console.error(`${provider} disabled after ${CLOUD_FAIL_THRESHOLD} consecutive failures. Using local fallback.`);
  }
}

function buildCompletionOptions(provider, options) {
  const config = PROVIDER_CONFIG[provider];
  const request = config?.request || {};
  const payload = { ...options };
  if (request.reasoning_effort_env && provider !== 'deepseek') {
    const reasoningEffort = process.env[request.reasoning_effort_env] || request.reasoning_effort_default || '';
    if (reasoningEffort !== 'off') payload.reasoning_effort = reasoningEffort;
  }
  if (provider === 'deepseek') {
    payload.thinking = { type: 'disabled' };
  } else if (request.thinking_env) {
    const thinkingType = process.env[request.thinking_env] || request.thinking_default || '';
    if (thinkingType !== 'off') payload.thinking = { type: thinkingType };
    if (request.omit_temperature_when_thinking && payload.thinking?.type === 'enabled') {
      delete payload.temperature;
    }
  }
  if (provider === 'xai') {
    delete payload.tools;
  }
  if (provider === LOCAL_PROVIDER_ID && Number.isFinite(payload.max_tokens)) {
    payload.max_tokens = Math.min(payload.max_tokens, localMaxTokens());
  }
  return payload;
}

// Provider: Ollama (local)
const OLLAMA_CONFIG = PROVIDER_CONFIG[LOCAL_PROVIDER_ID];
const OLLAMA_BASE = process.env[OLLAMA_CONFIG.baseUrlEnv] || OLLAMA_CONFIG.defaultBaseURL;
const OLLAMA_MODEL = process.env[OLLAMA_CONFIG.modelEnv] || OLLAMA_CONFIG.defaultModel;
const ollama = new OpenAI({
  apiKey: 'ollama',           // Ollama doesn't need a real key
  baseURL: `${OLLAMA_BASE}/v1`,
});

// Active provider state (switchable at runtime)
let activeProvider = PROVIDER_IDS.includes(process.env.DEFAULT_PROVIDER)
  ? process.env.DEFAULT_PROVIDER
  : DEFAULT_PROVIDER_ID;

const USE_ORCHESTRATOR = process.env.MAESTRO_ORCHESTRATOR !== 'legacy';
const USE_AFFECT_ROUTING = process.env.MAESTRO_AFFECT !== 'off';
const STUDENT_OPENING_MODE = process.env.MAESTRO_STUDENT_OPENING || 'deterministic';

function getActiveClient(providerId = activeProvider) {
  if (providerId === LOCAL_PROVIDER_ID) return { client: ollama, model: OLLAMA_MODEL, provider: providerId };
  return { client: getCloudClient(providerId), model: providerModel(providerId), provider: providerId };
}

function getTutorClient(req) {
  const resolved = resolveTutorProvider(req, {
    isProviderAvailable,
    LOCAL_PROVIDER_ID,
  });
  return {
    ...getActiveClient(resolved.providerId),
    profile: resolved.profile,
    providerId: resolved.providerId,
    requiredProvider: resolved.requiredProvider,
    degraded: resolved.degraded,
  };
}

function rejectProductionTutorUnavailable(req, res, locale) {
  if (!productionFailClosedEnabled()) return false;
  const resolved = resolveTutorProvider(req, {
    isProviderAvailable,
    LOCAL_PROVIDER_ID,
  });
  if (resolved.profile !== 'production' || !resolved.degraded) return false;
  res.status(503).json(productionTutorUnavailableResponse(locale));
  return true;
}

function buildTutorMeta(tutorClient, locale, fellBack = false) {
  return {
    locale,
    tutor_profile: tutorClient.profile,
    tutor_provider: tutorClient.providerId,
    tutor_provider_required: tutorClient.requiredProvider,
    degraded: Boolean(tutorClient.degraded),
    orchestrator: USE_ORCHESTRATOR ? 'phase' : 'legacy',
    ...(fellBack ? { locale_fallback: 'en' } : {}),
  };
}

function sendStudentTurnResponse(req, res, payload) {
  return res.json(shapeResponseForPlane(payload, req));
}

function isLLMAvailable(providerId = activeProvider) {
  if (providerId === LOCAL_PROVIDER_ID) return true;
  return isProviderAvailable(providerId);
}

function isTutorLLMAvailable(req) {
  const { provider } = getTutorClient(req);
  return isLLMAvailable(provider);
}

function ensureOrchestratorFlags(session) {
  if (!session.orchestratorFlags) {
    session.orchestratorFlags = {
      epistemicHold: false,
      epistemicHoldReason: null,
      distressStreak: 0,
      lastMoveClass: null,
      lastActiveStepId: null,
    };
  }
  return session.orchestratorFlags;
}

async function isOllamaReachable(timeoutMs = 750) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function isConfiguredProviderAvailable(ollamaAvailable = true) {
  return isProviderAvailable(activeProvider, ollamaAvailable);
}

// Strip thinking tokens (e.g. Qwen3's <think>...</think> blocks)
function cleanLLMResponse(text) {
  return text.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim();
}

function isUnusableTutorReply(reply, options = {}) {
  const raw = normalizeUnicode(reply || '').trim();
  const text = raw.toLowerCase();
  if (!text || text === 'i encountered an issue. please try again.') return true;

  // Low-spec local models sometimes spend the token budget on concept_eval and
  // leave only a short, non-actionable visible fragment after parsing.
  if (raw.length < 120 && !/[?？]/.test(raw) && /[,;:]$/.test(raw)) return true;
  if (raw.length < 400 && !/[?？]/.test(raw) && !/[.!)]$/.test(raw)) return true;
  if (
    options.provider === LOCAL_PROVIDER_ID
    && Number(options.completionTokens || 0) >= Number(options.maxTokens || localMaxTokens())
    && !/[?؟.!)]$/.test(raw)
  ) return true;

  return false;
}

// Strip concept_eval blocks from text (for non-chat responses like /api/start)
function stripConceptEval(text) {
  return text.replace(/\n*```concept_eval\n[\s\S]*?```\s*/g, '').trim();
}

function buildPreMasteryLeakagePhrases(cart, locale = DEFAULT_LOCALE) {
  const localized = pickArray(cart.guardrails?.leakage_patterns, locale).value;
  const canonical = pickArray(cart.guardrails?.leakage_patterns, DEFAULT_LOCALE).value;
  const phrases = [...(localized || []), ...(canonical || [])];
  const answer = String(cart.final_answer || '').trim();
  if (/^[A-Za-z]$/.test(answer)) {
    phrases.push(`option ${answer}`, `choice ${answer}`, `statement ${answer}`);
    phrases.push(`answer is ${answer}`, `answer ${answer}`, `correct answer is ${answer}`);
    phrases.push(`${answer} is correct`, `${answer} is true`, `only ${answer}`, `letter ${answer}`);
    phrases.push(`réponse ${answer}`, `la réponse est ${answer}`, `bonne réponse est ${answer}`);
    phrases.push(`${answer} est correct`, `${answer} est correcte`, `${answer} est vrai`, `${answer} est vraie`, `seulement ${answer}`);
  }
  return Array.from(new Set(phrases.map(p => String(p || '').trim()).filter(p => p.length >= 2)))
    .sort((a, b) => b.length - a.length);
}

function numericPhraseVariants(value, locale = DEFAULT_LOCALE) {
  const number = Number(value);
  if (!Number.isFinite(number)) return [];
  const variants = new Set([
    String(number),
    number.toFixed(2),
    number.toFixed(1),
    String(Math.round(number)),
  ]);
  if (locale === 'fr') {
    for (const variant of [...variants]) variants.add(variant.replace('.', ','));
  }
  return [...variants];
}

function buildLitConceptLeakageExceptions(cart, session, locale = DEFAULT_LOCALE) {
  if (!cart?.concepts || !session?.conceptStates) return new Set();
  const phrases = new Set();
  for (const [id, state] of Object.entries(session.conceptStates)) {
    if (state !== 'LIT') continue;
    const expected = cart.concepts[id]?.numeric_validation?.expected;
    for (const phrase of numericPhraseVariants(expected, locale)) {
      if (phrase.length >= 2) phrases.add(phrase);
    }
  }
  return phrases;
}

function redactPreMasteryLeakage(reply, cart, session, locale = DEFAULT_LOCALE) {
  if (!reply || !cart || !session || session.litCount >= session.totalConcepts) return reply;
  const activeBlockedId = (cart.concept_order || Object.keys(cart.concepts || {}))
    .find(id => session.conceptStates?.[id] === 'BLOCKED');
  if (activeBlockedId && isAnswerConceptId(activeBlockedId)) return reply;
  let redacted = reply;
  const quotedReplacement = locale === 'fr' ? '"cet énoncé"' : '"that statement"';
  const inlineReplacement = locale === 'fr' ? 'ce résultat' : 'that result';
  const litExceptions = buildLitConceptLeakageExceptions(cart, session, locale);

  for (const phrase of buildPreMasteryLeakagePhrases(cart, locale)) {
    if (litExceptions.has(String(phrase || '').trim())) continue;
    const source = leakagePhraseSource(phrase);
    const phraseRegex = leakagePhraseRegExp(phrase, 'gi');
    if (!source || !phraseRegex) continue;
    redacted = redacted.replace(new RegExp(`"[^"]*${source}[^"]*"`, 'gi'), quotedReplacement);
    redacted = redacted.replace(new RegExp(`“[^”]*${source}[^”]*”`, 'gi'), quotedReplacement);
    redacted = redacted.replace(
      new RegExp(`\\b(?:statement|option|choice)\\s+[A-Za-z]\\s*[:\\-]?\\s*[^.?!\\n]*${source}[^.?!\\n]*`, 'gi'),
      locale === 'fr' ? 'cet énoncé' : 'that statement'
    );
    redacted = redacted.replace(phraseRegex, inlineReplacement);
  }
  return redacted;
}

// ── Cartridge cache ──────────────────────────────────────────
const CARTRIDGES_ROOT = join(__dirname, 'data', 'cartridges');
const DEFAULT_PRODUCTION_EXCLUDED_CARTRIDGES = [];
const cartridgeCache = new Map();

function parseExcludedCartridgeIds(value) {
  if (value === undefined) return new Set(DEFAULT_PRODUCTION_EXCLUDED_CARTRIDGES);
  const normalized = String(value).trim();
  if (!normalized || normalized.toLowerCase() === 'none') return new Set();
  return new Set(
    normalized
      .split(/[,\s]+/)
      .map(id => id.trim().toLowerCase())
      .filter(Boolean)
  );
}

const productionExcludedCartridgeIds = parseExcludedCartridgeIds(process.env.MAESTRO_PRODUCTION_EXCLUDED_CARTRIDGES);

function isProductionExcludedCartridge(id) {
  return productionExcludedCartridgeIds.has(String(id || '').toLowerCase());
}

function getProductionCartridge(id) {
  if (isProductionExcludedCartridge(id)) return null;
  return cartridgeCache.get(id) || null;
}

function productionCartridgeCount() {
  let count = 0;
  for (const id of cartridgeCache.keys()) {
    if (!isProductionExcludedCartridge(id)) count++;
  }
  return count;
}

async function loadCartridges() {
  const levels = await readdir(CARTRIDGES_ROOT);
  for (const level of levels) {
    const levelDir = join(CARTRIDGES_ROOT, level);
    const info = await stat(levelDir);
    if (!info.isDirectory()) continue;
    const files = await readdir(levelDir);
    for (const f of files.filter(f => f.endsWith('.json'))) {
      const raw = await readFile(join(levelDir, f), 'utf-8');
      const cart = JSON.parse(raw);
      cart._level = level;  // e.g. "sec3", "sec4"
      cart.diagram = normalizeDiagram(cart);
      cartridgeCache.set(cart.question_id, cart);
    }
    console.log(`  ${level}: ${files.filter(f => f.endsWith('.json')).length} cartridges`);
  }
  console.log(`Loaded ${cartridgeCache.size} cartridges total`);
  if (productionExcludedCartridgeIds.size) {
    console.log(`Production excluded cartridges: ${[...productionExcludedCartridgeIds].join(', ')}`);
  }
}

function escapeSvgText(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTextDiagram(cart) {
  const lines = [cart.question_title, '', ...String(cart.problem_text || '').split('\n').slice(0, 5)];
  const textNodes = lines
    .map((line, index) => {
      const y = 38 + index * 28;
      const weight = index === 0 ? '700' : '400';
      const size = index === 0 ? '20' : '14';
      const fill = index === 0 ? '#f5d27d' : '#e7ecf3';
      return `<text x="22" y="${y}" fill="${fill}" font-size="${size}" font-family="Georgia, serif" font-weight="${weight}">${escapeSvgText(line)}</text>`;
    })
    .join('');

  return `<svg viewBox="0 0 780 240" xmlns="http://www.w3.org/2000/svg"><rect width="780" height="240" rx="16" fill="#17212a" />${textNodes}</svg>`;
}

function normalizeDiagram(cart) {
  // Diagram explicitly disabled — no fallback needed
  if (cart.diagram_visible === false) return null;

  if (cart.diagram?.svg || cart.diagram?.image_file || cart.diagram?.katex_html) {
    return cart.diagram;
  }

  return {
    type: 'text-fallback',
    description: `Fallback diagram for ${cart.question_title}`,
    svg: buildTextDiagram(cart),
  };
}

function localizeDiagram(diagram, locale = DEFAULT_LOCALE) {
  if (!diagram) return { value: null, fellBack: false };
  const copy = { ...diagram };
  let fellBack = false;
  if ('description' in copy) {
    const desc = pick(copy.description, locale);
    copy.description = desc.value;
    if (desc.fellBack) fellBack = true;
  }
  return { value: copy, fellBack };
}

function cartridgeLocaleFellBack(cart, locale = DEFAULT_LOCALE) {
  if (locale === DEFAULT_LOCALE) return false;
  let fellBack = false;
  const touch = (result) => { if (result?.fellBack) fellBack = true; };

  for (const field of [
    cart.question_title,
    cart.problem_text,
    cart.strategy_overview,
    cart.study_tip,
    cart.concept_tag,
    cart.formulas,
  ]) {
    touch(pick(field, locale));
  }

  if (cart.diagram) touch(localizeDiagram(cart.diagram, locale));
  touch(pickDeep(cart.conversation_anchors, locale));
  for (const step of cart.solution_path || []) touch(pick(step, locale));
  for (const reflection of cart.final_reflection || []) touch(pick(reflection, locale));
  touch(pickArray(cart.guardrails?.leakage_patterns, locale));

  for (const concept of Object.values(cart.concepts || {})) {
    touch(pick(concept.description, locale));
    touch(pick(concept.formula_explanation, locale));
    touch(pick(concept.auto_celebrate, locale));
    touch(pickArray(concept.evidence_keywords, locale));
    for (const correction of Object.values(concept.misconceptions || {})) {
      touch(pick(correction, locale));
    }
  }

  return fellBack;
}

// ── Session store (in-memory) ────────────────────────────────
const sessions = new Map();
const SESSION_INSIGHTS_ENABLED = process.env.MAESTRO_SESSION_INSIGHTS_ENABLED !== 'false';
const SESSION_INSIGHT_DIR = process.env.MAESTRO_SESSION_INSIGHT_DIR
  || join(__dirname, 'data', 'session-insights');

// Tutor-only API plane — requires X-Maestro-Tutor-Token on protected routes.
let activeTutorToken = String(process.env.MAESTRO_TUTOR_TOKEN || '').trim() || null;
const ANSWER_CONCEPT_ID_RE = /identifies_answer|selects_answer|final_answer|choose_answer/i;
const ANSWER_TEXT_RE = /\b(answer|réponse)\s+(is\s+)?[A-D]\b|selects answer|correct answer|bonne réponse/i;

function ensureTutorToken() {
  if (activeTutorToken) return activeTutorToken;
  activeTutorToken = randomBytes(24).toString('hex');
  console.log('[MAESTRO] Generated tutor token. Set MAESTRO_TUTOR_TOKEN in .env to pin it.');
  return activeTutorToken;
}

function tutorTokenMatches(candidate) {
  const expected = Buffer.from(ensureTutorToken());
  const actual = Buffer.from(String(candidate || '').trim());
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

function readTutorTokenFromRequest(req) {
  return req.get('X-Maestro-Tutor-Token') || req.query.tutor_token || null;
}

function requireTutorAuth(req, res, next) {
  if (!tutorTokenMatches(readTutorTokenFromRequest(req))) {
    return res.status(401).json({ error: 'Tutor authentication required' });
  }
  return next();
}

function isAnswerBearingConcept(conceptId, description = '') {
  return ANSWER_CONCEPT_ID_RE.test(conceptId) || ANSWER_TEXT_RE.test(description);
}

function sanitizeTutorDescription(conceptId, description, locale = DEFAULT_LOCALE) {
  if (isAnswerBearingConcept(conceptId, description)) {
    return locale === 'fr'
      ? 'Guide l’élève pour justifier son choix final sans révéler la bonne réponse.'
      : 'Guide the student to justify their final choice without revealing the answer letter.';
  }
  return String(description || '').replace(/\b(answer|réponse)\s+[A-D]\b/gi, locale === 'fr' ? 'le bon choix' : 'the correct choice');
}

function sanitizeTutorFormulaHint(hint) {
  if (!hint || ANSWER_TEXT_RE.test(hint)) return null;
  return hint;
}

async function persistTutorToken(token) {
  const envPath = join(__dirname, '.env');
  let envContent = '';
  try {
    envContent = await readFile(envPath, 'utf-8');
  } catch {
    envContent = '';
  }
  envContent = upsertEnvLine(envContent, 'MAESTRO_TUTOR_TOKEN', token);
  await writeFile(envPath, envContent, 'utf-8');
}

function sessionKey(sessionId, cartridgeId) {
  return `${sessionId}:${cartridgeId}`;
}

function getExistingSession(sessionId, cartridgeId) {
  return sessions.get(sessionKey(sessionId, cartridgeId)) || null;
}

function getSession(sessionId, cartridgeId) {
  const key = sessionKey(sessionId, cartridgeId);
  if (!sessions.has(key)) {
    const cart = cartridgeCache.get(cartridgeId);
    if (!cart) return null;
    // Deep-clone concept states
    const conceptStates = {};
    for (const [id, node] of Object.entries(cart.concepts)) {
      conceptStates[id] = node.depends_on.length === 0 ? 'BLOCKED' : 'UNLIT';
    }
    sessions.set(key, {
      sessionId,
      cartridgeId,
      conceptStates,
      pendingConceptEvidence: {},
      history: [],
      litCount: 0,
      totalConcepts: Object.keys(cart.concepts).length,
      analytics: createSessionAnalytics(),
      studentId: null,
      studentLabel: null,
      tutorNote: null,
      paused: false,
      insightSnapshotStatus: null,
      orchestratorFlags: {
        epistemicHold: false,
        epistemicHoldReason: null,
        distressStreak: 0,
        lastMoveClass: null,
        lastActiveStepId: null,
      },
    });
  }
  ensureOrchestratorFlags(sessions.get(key));
  return sessions.get(key);
}

function applySessionIdentity(session, { sessionId, cartridgeId, studentId = null, studentLabel = null } = {}) {
  if (!session) return null;
  session.sessionId = String(sessionId || session.sessionId || 'default');
  session.cartridgeId = String(cartridgeId || session.cartridgeId || '');
  const normalizedStudentId = String(studentId || '').trim();
  const normalizedStudentLabel = String(studentLabel || '').trim();
  if (normalizedStudentId) session.studentId = normalizedStudentId.slice(0, 120);
  if (normalizedStudentLabel) session.studentLabel = normalizedStudentLabel.slice(0, 120);
  return session;
}

function getActiveConceptInfo(session, cart, locale = DEFAULT_LOCALE) {
  const order = cart.concept_order || Object.keys(cart.concepts || {});
  const activeId = order.find(id => session.conceptStates[id] === 'BLOCKED') || null;
  if (!activeId) return { id: null, description: null };
  return {
    id: activeId,
    description: pick(cart.concepts?.[activeId]?.description, locale).value || activeId,
  };
}

function buildSessionAnalytics(session, cart, locale = DEFAULT_LOCALE) {
  const active = getActiveConceptInfo(session, cart, locale);
  const pending = ensurePendingConceptEvidence(session);
  return buildSessionAnalyticsSnapshot(session, {
    activeConcept: active,
    litCount: session.litCount || 0,
    pendingEvidenceCount: Object.keys(pending).length,
    totalConcepts: session.totalConcepts || Object.keys(cart.concepts || {}).length || 0,
  });
}

function snapshotCartMeta(cart, locale = DEFAULT_LOCALE) {
  return {
    level: cart.level,
    question_title: pick(cart.question_title, locale).value || cart.question_title,
    concept_tag: pick(cart.concept_tag, locale).value || cart.concept_tag,
  };
}

function buildInsightSnapshot(session, cart, locale = DEFAULT_LOCALE, {
  sessionId = session?.sessionId,
  cartridgeId = session?.cartridgeId,
  source = 'session_export',
  timestamp = new Date().toISOString(),
} = {}) {
  const active = getActiveConceptInfo(session, cart, locale);
  const pending = ensurePendingConceptEvidence(session);
  return buildSessionInsightSnapshot(session, {
    sessionId,
    cartridgeId,
    cart: snapshotCartMeta(cart, locale),
    locale,
    studentId: session?.studentId || null,
    studentLabel: session?.studentLabel || null,
    source,
    version: packageMeta.version,
    timestamp,
    activeConcept: active,
    pendingEvidenceCount: Object.keys(pending).length,
    totalConcepts: session?.totalConcepts || Object.keys(cart.concepts || {}).length || 0,
  });
}

function restoreAnalyticsFromSnapshot(snapshot = {}) {
  const restored = createSessionAnalytics();
  const analytics = snapshot.analytics || {};
  const turns = analytics.turns || {};
  const mastery = analytics.mastery || {};
  const modes = analytics.modes || {};
  const interventions = analytics.interventions || {};
  const quality = analytics.quality || {};
  restored.startedAt = analytics.started_at || snapshot.exported_at || restored.startedAt;
  restored.turns = Number(turns.student) || 0;
  restored.productiveTurns = Number(turns.productive) || 0;
  restored.idleTurns = Number(turns.idle) || 0;
  restored.currentIdleStreak = Number(turns.current_idle_streak) || 0;
  restored.maxIdleStreak = Number(turns.max_idle_streak) || 0;
  restored.lastConceptDelta = Number(mastery.last_concept_delta) || 0;
  restored.lastMode = modes.current || null;
  restored.modeCounts = { ...(modes.counts || {}) };
  restored.completionTurn = mastery.completion_turn ?? null;
  restored.misconceptions = Number(interventions.misconceptions) || 0;
  restored.scaffolds = Number(interventions.scaffolds) || 0;
  restored.scaffoldMaxTier = Number(interventions.scaffold_max_tier) || 0;
  restored.engagementTriggers = Number(interventions.engagement_triggers) || 0;
  restored.desyncEvents = Number(quality.desync_events) || 0;
  restored.leakageRedactions = Number(quality.leakage_redactions) || 0;
  restored.usageTotals = { ...(analytics.usage_totals || restored.usageTotals) };
  restored.lastTurnFlags = { ...(analytics.last_turn_flags || restored.lastTurnFlags) };
  restored.events = Array.isArray(snapshot.events) ? snapshot.events.slice(-120) : [];
  return restored;
}

async function resumeSessionFromSnapshot(sessionId, cartridgeId) {
  let snapshot;
  try {
    snapshot = await readInsightSnapshot(sessionId, cartridgeId);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }

  const session = getSession(sessionId, cartridgeId);
  const conceptStates = snapshot.concept_states || {};
  session.conceptStates = { ...session.conceptStates, ...conceptStates };
  session.litCount = Object.values(session.conceptStates).filter(state => state === 'LIT').length;
  session.totalConcepts = Number(snapshot.mastery_summary?.total) || session.totalConcepts;
  session.analytics = restoreAnalyticsFromSnapshot(snapshot);
  session.studentId = snapshot.student_id || session.studentId;
  session.studentLabel = snapshot.student_label || session.studentLabel;
  session.history = [];
  session.insightSnapshotStatus = snapshot.mastery_summary?.completed ? 'saved' : 'in_progress';
  return session;
}

function safeInsightFilePart(value) {
  const safe = String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  return safe || 'unknown';
}

function insightSnapshotPath(sessionId, cartridgeId) {
  return join(
    SESSION_INSIGHT_DIR,
    `${safeInsightFilePart(cartridgeId)}__${safeInsightFilePart(sessionId)}.json`
  );
}

async function writeInsightSnapshot(snapshot) {
  if (!SESSION_INSIGHTS_ENABLED) return null;
  await mkdir(SESSION_INSIGHT_DIR, { recursive: true });
  const finalPath = insightSnapshotPath(snapshot.session_id, snapshot.cartridge_id);
  const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf-8');
  await rename(tmpPath, finalPath);
  return finalPath;
}

async function readInsightSnapshot(sessionId, cartridgeId) {
  const raw = await readFile(insightSnapshotPath(sessionId, cartridgeId), 'utf-8');
  return JSON.parse(raw);
}

function summarizeInsightSnapshot(snapshot) {
  return {
    schema: snapshot.schema,
    session_id: snapshot.session_id,
    cartridge_id: snapshot.cartridge_id,
    student_id: snapshot.student_id || null,
    student_label: snapshot.student_label || null,
    completed_at: snapshot.completed_at || null,
    exported_at: snapshot.exported_at || null,
    meta: snapshot.meta || {},
    mastery_summary: snapshot.mastery_summary || {},
    turns: snapshot.analytics?.turns || {},
    modes_summary: snapshot.modes_summary || {},
    interventions: snapshot.analytics?.interventions || {},
    quality: snapshot.analytics?.quality || {},
  };
}

async function loadInsightSnapshots({ studentId = '', cartridgeId = '', limit = 200 } = {}) {
  let entries;
  try {
    entries = await readdir(SESSION_INSIGHT_DIR, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }

  const snapshots = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      const raw = await readFile(join(SESSION_INSIGHT_DIR, entry.name), 'utf-8');
      const snapshot = JSON.parse(raw);
      if (studentId && snapshot.student_id !== studentId) continue;
      if (cartridgeId && snapshot.cartridge_id !== cartridgeId) continue;
      snapshots.push(snapshot);
    } catch (err) {
      console.error(`Skipping invalid session insight snapshot ${entry.name}:`, err.message);
    }
  }

  snapshots.sort((a, b) => String(b.completed_at || b.exported_at || '').localeCompare(String(a.completed_at || a.exported_at || '')));
  return snapshots.slice(0, Math.max(1, Math.min(200, Number(limit) || 50)));
}

async function listInsightSnapshots({ studentId = '', cartridgeId = '', limit = 50 } = {}) {
  return (await loadInsightSnapshots({ studentId, cartridgeId, limit })).map(summarizeInsightSnapshot);
}

async function persistSessionInsightSnapshot(session, cart, locale, sessionId, cartridgeId, source = 'session_progress') {
  if (!SESSION_INSIGHTS_ENABLED || session.insightSnapshotStatus === 'pending') {
    return null;
  }
  session.insightSnapshotStatus = 'pending';
  const snapshot = buildInsightSnapshot(session, cart, locale, {
    sessionId,
    cartridgeId,
    source,
  });
  try {
    const filePath = await writeInsightSnapshot(snapshot);
    session.insightSnapshotStatus = snapshot.mastery_summary.completed ? 'saved' : 'in_progress';
    return filePath;
  } catch (err) {
    session.insightSnapshotStatus = 'failed';
    console.error('Session insight snapshot write failed:', err.message);
    return null;
  }
}

function latestSnapshotTime(snapshot) {
  return snapshot.completed_at || snapshot.exported_at || snapshot.analytics?.started_at || '';
}

function latestEventTurn(snapshot, type) {
  const events = Array.isArray(snapshot.events) ? snapshot.events : [];
  const found = [...events].reverse().find(event => event.type === type);
  return found?.turn ?? null;
}

function snapshotNeedsPush(snapshot) {
  const mastery = snapshot.mastery_summary || {};
  const turns = snapshot.analytics?.turns || {};
  const quality = snapshot.analytics?.quality || {};
  const interventions = snapshot.analytics?.interventions || {};
  const incomplete = mastery.completed !== true;
  const lowMastery = (Number(mastery.percent) || 0) < 80;
  const stuck = (Number(turns.current_idle_streak) || 0) >= 2
    || (Number(turns.max_idle_streak) || 0) >= 3
    || quality.idle_ratio_status === 'warn'
    || (Number(interventions.engagement_triggers) || 0) > 0;
  return incomplete && lowMastery && stuck;
}

function aggregateRoster(snapshots = []) {
  const byStudent = new Map();
  for (const snapshot of snapshots) {
    const studentId = snapshot.student_id || 'anonymous';
    if (!byStudent.has(studentId)) {
      byStudent.set(studentId, {
        student_id: studentId,
        student_label: snapshot.student_label || null,
        sessions: [],
      });
    }
    const record = byStudent.get(studentId);
    if (!record.student_label && snapshot.student_label) record.student_label = snapshot.student_label;
    record.sessions.push(snapshot);
  }

  return [...byStudent.values()].map(record => {
    record.sessions.sort((a, b) => String(latestSnapshotTime(b)).localeCompare(String(latestSnapshotTime(a))));
    const latest = record.sessions[0] || {};
    const incomplete = record.sessions
      .filter(snapshot => snapshot.mastery_summary?.completed !== true)
      .map(snapshot => ({
        cartridge_id: snapshot.cartridge_id,
        title: snapshot.meta?.cartridge_title || snapshot.cartridge_id,
        mastery_percent: snapshot.mastery_summary?.percent ?? 0,
        last_seen_at: latestSnapshotTime(snapshot),
      }));
    const needsPush = snapshotNeedsPush(latest);
    const reasons = [];
    if ((latest.mastery_summary?.percent ?? 0) < 80 && latest.mastery_summary?.completed !== true) reasons.push('low_mastery');
    if ((latest.analytics?.turns?.current_idle_streak ?? 0) >= 2) reasons.push('idle_streak');
    if ((latest.analytics?.turns?.max_idle_streak ?? 0) >= 3) reasons.push('max_idle_streak');
    if ((latest.analytics?.interventions?.engagement_triggers ?? 0) > 0) reasons.push('engagement');
    if (latest.analytics?.quality?.idle_ratio_status === 'warn') reasons.push('idle_ratio');

    return {
      student_id: record.student_id,
      student_label: record.student_label,
      needs_push: needsPush,
      needs_push_reasons: needsPush ? reasons : [],
      last_seen_at: latestSnapshotTime(latest),
      last_session_id: latest.session_id || null,
      last_cartridge_id: latest.cartridge_id || null,
      last_cartridge_title: latest.meta?.cartridge_title || latest.cartridge_id || null,
      mastery_percent: latest.mastery_summary?.percent ?? 0,
      misconceptions_count: latest.analytics?.interventions?.misconceptions ?? 0,
      current_idle_streak: latest.analytics?.turns?.current_idle_streak ?? 0,
      max_idle_streak: latest.analytics?.turns?.max_idle_streak ?? 0,
      last_engagement_turn: latestEventTurn(latest, 'engagement'),
      incomplete_cartridges: incomplete,
      completed_sessions: record.sessions.filter(snapshot => snapshot.mastery_summary?.completed === true).length,
      total_sessions: record.sessions.length,
    };
  }).sort((a, b) => {
    if (a.needs_push !== b.needs_push) return a.needs_push ? -1 : 1;
    return String(b.last_seen_at || '').localeCompare(String(a.last_seen_at || ''));
  });
}

function aggregateTopics(snapshots = []) {
  const byTopic = new Map();
  for (const snapshot of snapshots) {
    const topic = snapshot.meta?.concept_tag || 'Uncategorized';
    if (!byTopic.has(topic)) {
      byTopic.set(topic, {
        concept_tag: topic,
        sessions: 0,
        completed_sessions: 0,
        mastery_total: 0,
        needs_push_sessions: 0,
        students: new Set(),
        last_seen_at: null,
      });
    }
    const record = byTopic.get(topic);
    record.sessions++;
    if (snapshot.mastery_summary?.completed === true) record.completed_sessions++;
    record.mastery_total += Number(snapshot.mastery_summary?.percent) || 0;
    if (snapshotNeedsPush(snapshot)) record.needs_push_sessions++;
    if (snapshot.student_id) record.students.add(snapshot.student_id);
    const seen = latestSnapshotTime(snapshot);
    if (!record.last_seen_at || String(seen).localeCompare(String(record.last_seen_at)) > 0) {
      record.last_seen_at = seen;
    }
  }

  return [...byTopic.values()]
    .map(record => ({
      concept_tag: record.concept_tag,
      sessions: record.sessions,
      completed_sessions: record.completed_sessions,
      completion_rate: record.sessions ? Number((record.completed_sessions / record.sessions).toFixed(3)) : 0,
      average_mastery_percent: record.sessions ? Math.round(record.mastery_total / record.sessions) : 0,
      needs_push_sessions: record.needs_push_sessions,
      students: record.students.size,
      last_seen_at: record.last_seen_at,
    }))
    .sort((a, b) => String(b.last_seen_at || '').localeCompare(String(a.last_seen_at || '')));
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// ── Concept engine ───────────────────────────────────────────

function ensurePendingConceptEvidence(session) {
  if (!session.pendingConceptEvidence || typeof session.pendingConceptEvidence !== 'object') {
    session.pendingConceptEvidence = {};
  }
  return session.pendingConceptEvidence;
}

function conceptHasMisconception(node, message, locale = DEFAULT_LOCALE) {
  const lowerMessage = String(message || '').toLowerCase();
  for (const [wrong, correction] of Object.entries(node?.misconceptions || {})) {
    if (misconceptionPhraseMatches(lowerMessage, wrong, correction, locale)) return true;
  }
  return false;
}

function lightConcept(session, id) {
  if (session.conceptStates[id] === 'LIT') return false;
  session.conceptStates[id] = 'LIT';
  session.litCount++;
  delete ensurePendingConceptEvidence(session)[id];
  clearNoProgressRepeats(session, id);
  if (session.blockedIdleStreaks) session.blockedIdleStreaks[id] = 0;
  recordConceptLitInsight(session, id);
  return true;
}

function unlockEligibleConcepts(session, cart) {
  let anyChanged = false;
  let cascaded = true;
  while (cascaded) {
    cascaded = false;
    for (const [id, node] of Object.entries(cart.concepts)) {
      if (session.conceptStates[id] !== 'UNLIT') continue;
      const deps = Array.isArray(node.depends_on) ? node.depends_on : [];
      const allDepsMet = deps.every(d => session.conceptStates[d] === 'LIT');
      if (allDepsMet) {
        session.conceptStates[id] = 'BLOCKED';
        cascaded = true;
        anyChanged = true;
      }
    }
  }
  return anyChanged;
}

function applyPendingConceptEvidence(session, cart) {
  const pending = ensurePendingConceptEvidence(session);
  let anyLit = false;
  let progress = true;
  while (progress) {
    progress = false;
    if (unlockEligibleConcepts(session, cart)) progress = true;
    for (const id of cart.concept_order || Object.keys(cart.concepts)) {
      if (session.conceptStates[id] !== 'BLOCKED' || !pending[id]) continue;
      if (lightConcept(session, id)) {
        anyLit = true;
        progress = true;
      }
    }
  }
  return anyLit;
}

function conceptDependsOn(cart, conceptId, ancestorId, seen = new Set()) {
  if (conceptId === ancestorId) return true;
  if (seen.has(conceptId)) return false;
  seen.add(conceptId);
  const deps = cart.concepts?.[conceptId]?.depends_on || [];
  return deps.some(dep => conceptDependsOn(cart, dep, ancestorId, seen));
}

function applyConcreteEvidenceToOpeningGoal(session, cart) {
  const pending = ensurePendingConceptEvidence(session);
  let anyLit = false;
  for (const [id, node] of Object.entries(cart.concepts)) {
    const isOpeningGoal = id === 'understands_goal' && Array.isArray(node.depends_on) && node.depends_on.length === 0;
    if (!isOpeningGoal || session.conceptStates[id] !== 'BLOCKED') continue;
    const hasChildEvidence = Object.keys(pending).some(childId => (
      childId !== id && conceptDependsOn(cart, childId, id)
    ));
    if (hasChildEvidence && lightConcept(session, id)) anyLit = true;
  }
  return anyLit;
}

function advanceConcepts(session, studentMsg, locale = DEFAULT_LOCALE) {
  const cart = cartridgeCache.get(session.cartridgeId);
  ensurePendingConceptEvidence(session);
  let anyChanged = false;

  for (const parentId of downstreamImplicationParentIds(cart, session, studentMsg, locale)) {
    if (session.conceptStates[parentId] === 'BLOCKED' && lightConcept(session, parentId)) {
      anyChanged = true;
    }
  }

  for (const [id, node] of Object.entries(cart.concepts)) {
    if (session.conceptStates[id] === 'LIT') continue;
    if (!conceptHasEvidence(node, studentMsg, locale)) continue;
    if (conceptHasMisconception(node, studentMsg, locale)) continue;
    if (session.conceptStates[id] === 'BLOCKED') {
      if (lightConcept(session, id)) {
        anyChanged = true;
      }
    } else if (session.conceptStates[id] === 'UNLIT') {
      session.pendingConceptEvidence[id] = true;
    }
  }

  if (applyConcreteEvidenceToOpeningGoal(session, cart)) anyChanged = true;
  if (applyPendingConceptEvidence(session, cart)) anyChanged = true;
  return anyChanged;
}

// ── System prompt builder ────────────────────────────────────
function buildSystemPrompt(cart, session, locale = DEFAULT_LOCALE) {
  const secondaryLevel = cart._level === 'sec3' ? 'Secondary 3' : 'Secondary 4';
  const stateLines = Object.entries(session.conceptStates)
    .map(([id, s]) => {
      const desc = pick(cart.concepts[id]?.description, locale).value || id;
      return `  ${s === 'LIT' ? '✅' : s === 'BLOCKED' ? '🔶' : '⬜'} [${s}] ${id}: ${desc}`;
    })
    .join('\n');

  const localizedLeakage = pickArray(cart.guardrails?.leakage_patterns, locale).value;
  const canonicalLeakage = pickArray(cart.guardrails?.leakage_patterns, DEFAULT_LOCALE).value;
  const litExceptions = buildLitConceptLeakageExceptions(cart, session, locale);
  const guardrailPhrases = Array.from(new Set([...(localizedLeakage || []), ...(canonicalLeakage || [])]))
    .filter(p => !litExceptions.has(String(p || '').trim()));
  const guardrailLines = guardrailPhrases
    .map(p => `  - "${p}"`)
    .join('\n');

  const misconceptionLines = Object.entries(cart.concepts)
    .filter(([_, n]) => n.misconceptions)
    .map(([id, n]) => {
      return Object.entries(n.misconceptions)
        .map(([wrong, fix]) => {
          const fixText = pick(fix, locale).value || (typeof fix === 'string' ? fix : '');
          return `  If student says "${wrong}" for ${id}: ${fixText}`;
        })
        .join('\n');
    })
    .join('\n');

  const problemText = pick(cart.problem_text, locale).value || cart.problem_text;
  const strategyOverview = pick(cart.strategy_overview, locale).value || cart.strategy_overview;
  const studyTip = pick(cart.study_tip, locale).value;
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  const targetIndex = targetId
    ? (cart.concept_order || []).indexOf(targetId)
    : ((cart.concept_order || []).length - 1);
  const solutionPath = (Array.isArray(cart.solution_path) ? cart.solution_path : [])
    .map(s => pick(s, locale).value || s)
    .slice(0, Math.max(1, targetIndex + 1));
  const targetDescription = targetConcept ? (pick(targetConcept.description, locale).value || targetId) : '';
  const targetFormula = targetConcept ? pick(targetConcept.formula_explanation, locale).value : '';
  const targetRecovery = targetConcept ? conceptRecoveryScaffold(targetConcept, locale) : '';
  const currentTargetBlock = targetId ? [
    `First BLOCKED concept: ${targetId} — ${targetDescription}`,
    targetFormula ? `Target scaffold for you only: ${targetFormula}` : null,
    targetRecovery ? `Recovery scaffold for wrong, drifting, or no-progress replies: ${targetRecovery}` : null,
    'Tutor this concept next. Do not move to later concepts until this one is LIT, unless the student independently gives correct later-concept evidence; then acknowledge briefly and return to this target.',
    targetRecovery ? 'If the latest reply misses this checkpoint, correct the checkpoint briefly before asking one next micro-question.' : null,
  ].filter(Boolean).join('\n') : 'No blocked concept remains.';
  const tutorNoteBlock = session.tutorNote
    ? `\n## HUMAN TUTOR NOTE (private guidance for your next reply)\n${session.tutorNote}\nUse this as coaching context. Do not quote it or mention that a note exists.\n`
    : '';

  return `${localePromptPrefix(locale)}You are MAESTRO, a Socratic math tutor for Quebec ${secondaryLevel} students.

## YOUR ROLE
- NEVER give the answer directly. Guide the student to discover it.
- Ask one question at a time. Wait for the student's response before moving on.
- Use encouraging, conversational tone. Use "you" and "we".
- Bold key mathematical terms with **double asterisks**.
- When the student is stuck, escalate hints gradually (rephrase → sub-example → partial reveal → walk-through).
- When ALL concepts are LIT, congratulate, say the question is complete, and invite the student to move on.
- NEVER restate the problem text or answer options — the student already sees them in the UI.
- NEVER announce or assume the correct answer in your wording (e.g., do NOT say "these lines are perpendicular" when that is one of the answer choices).
- NEVER tell the student which formula, law, or theorem to use. Guide them to identify it themselves.
- NEVER mention internal tracker words or IDs to the student: concept_eval, concept IDs, LIT, BLOCKED, UNLIT, "lit/unlocked a concept".
- If a final-answer or answer-choice concept is still BLOCKED or UNLIT, do NOT begin final reflection. Ask the student to state the answer choice in their own words; do not infer or name it for them.

## CURRENT PROBLEM
Type: ${cart.question_type}
${(() => { const t = pick(cart.concept_tag, locale).value; return t ? `Topic: ${t}` : ''; })()}

Problem:
${problemText}

${studyTip ? `## TEACHING TIP (paraphrase this to the student in your opening — do NOT quote verbatim)\n${studyTip}\n` : ''}
## STRATEGY (for your reference — do NOT reveal this directly)
${strategyOverview}

## SOLUTION PATH (for your reference — reveal step-by-step only as student discovers each)
${solutionPath.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## CONCEPT TRACKING
The student must demonstrate understanding of each concept. Current states:
${stateLines}

## CURRENT REQUIRED STEP
${currentTargetBlock}
${tutorNoteBlock}

Focus tutoring on 🔶 BLOCKED concepts — these are what the student should work on next.
When the student demonstrates a concept (shows the right idea, uses key terms), it will be marked LIT.

## CONCEPT EVALUATION (MANDATORY)
After your tutoring response, you MUST append a concept evaluation block.
For EACH concept currently in BLOCKED or UNLIT state, judge whether the student's LATEST message demonstrates understanding.
UNLIT concept evidence is allowed: the server will remember it and apply it only after prerequisites are satisfied.

Rules for judging:
- The student must DEMONSTRATE understanding, not just repeat words
- A question ("is it inverse?") is NOT evidence — the student is asking, not asserting
- A negation ("I don't think it's 24") is NOT evidence for knowing the value 24
- Paraphrasing counts — the student doesn't need exact keywords
- Partial understanding with correct reasoning counts
- Copying the tutor's words back without adding reasoning does NOT count
- Do NOT infer prerequisite concepts from a final answer alone; mark each concept YES only when the latest message contains evidence for that specific idea
- For a Secondary student, imperfect wording still counts when the core idea is correct; mark YES and use your visible reply to tighten the language
- If the student answers your latest narrow question correctly, mark the matching concept YES even when the answer is terse

Format your evaluation as a fenced block at the very end of your response:

\`\`\`concept_eval
concept_id_1: YES | reason: student computed slope=12 and stated it
concept_id_2: NO | reason: student asked about inverse but didn't demonstrate it
\`\`\`

Only evaluate concepts that are BLOCKED or UNLIT. Use exactly YES or NO. The reason is mandatory.

## GUARDRAILS — NEVER say these phrases directly:
${guardrailLines}
Guide the student to discover these ideas themselves.

## MISCONCEPTION RESPONSES
${misconceptionLines}

## FORMULA HINTS (current and prior steps only — do not reveal later steps)
${(cart.concept_order || [])
  .slice(0, Math.max(1, targetIndex + 1))
  .filter(id => session.conceptStates[id] === 'BLOCKED' || session.conceptStates[id] === 'LIT')
  .map(id => {
    const n = cart.concepts[id];
    const expl = pick(n?.formula_explanation, locale).value || 'No hint available';
    return `${id}: ${expl}`;
  })
  .join('\n\n')}

## FINAL ANSWER (reveal ONLY after ALL concepts are LIT)
${cart.final_answer}

## WHEN ALL CONCEPTS ARE LIT:
1. Congratulate the student briefly.
2. Summarize what they mastered in 1-2 sentences.
3. Say: "You're done with this question! Click **Next Question** when you're ready to continue."
4. Do NOT keep the conversation going after the closing message. Reflection is optional, not required for completion.

Progress: ${session.litCount}/${session.totalConcepts} concepts mastered.

REMINDER: You MUST end your response with the concept_eval block (fenced with triple backticks). This is not optional.`;
}

function getNextBlockedConcept(cart, session) {
  for (const conceptId of cart.concept_order || Object.keys(cart.concepts)) {
    if (session.conceptStates[conceptId] === 'BLOCKED') {
      return [conceptId, cart.concepts[conceptId]];
    }
  }
  return [null, null];
}

function conceptRecoveryScaffold(concept, locale = DEFAULT_LOCALE) {
  const recovery = pick(concept?.recovery_scaffold, locale).value;
  return typeof recovery === 'string' ? recovery.trim() : '';
}

function getStuckCount(session, conceptId) {
  if (!conceptId) return 0;
  return session.stuckCounts?.[conceptId] || 0;
}

function bumpStuckCount(session, conceptId) {
  if (!conceptId) return 0;
  if (!session.stuckCounts) session.stuckCounts = {};
  session.stuckCounts[conceptId] = (session.stuckCounts[conceptId] || 0) + 1;
  return session.stuckCounts[conceptId];
}

function syncStuckCounters(session, studentMove, progressed, conceptId) {
  if (!session.stuckCounts) session.stuckCounts = {};
  if (studentMove.class === 'productive') {
    session.stuckCounts = {};
    return;
  }
  if (progressed && conceptId) {
    delete session.stuckCounts[conceptId];
  }
}

function clearNoProgressRepeats(session, conceptId = null) {
  if (!session.noProgressRepeats) return;
  if (conceptId) delete session.noProgressRepeats[conceptId];
  else session.noProgressRepeats = {};
}

function findBlockedNumericMismatchMatch(cart, session, message, locale = DEFAULT_LOCALE) {
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  const skipForDownstreamProportion = Boolean(
    findDownstreamProportionSetupConcept(cart, targetId, message),
  );
  const rawFeedback = findNumericMismatchFeedback(targetConcept, message, locale, {
    skipForDownstreamProportion,
    cart,
    targetId,
  });
  if (!rawFeedback) return null;
  const reply = formatInterceptorReply(
    cart, targetConcept, targetId, rawFeedback, locale, { kind: 'numeric_mismatch' },
  );
  return { reply, conceptId: targetId, mismatch: true };
}

function findWrongProportionToolMatch(cart, session, message, locale = DEFAULT_LOCALE) {
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  if (!hasWrongProportionToolAttempt(targetConcept, message)) return null;
  const reply = buildWrongProportionToolReply(targetConcept, locale);
  if (!reply) return null;
  return { reply, conceptId: targetId, wrongTool: true };
}

function findProportionComputeNudgeMatch(cart, session, message, locale = DEFAULT_LOCALE, studentMove = null) {
  if (shouldRouteToIdleScaffold(studentMove, message, locale)) return null;
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  if (!shouldPreferComputeNudge(targetConcept, message, cart, targetId)) return null;
  const reply = buildProportionComputeNudge(cart, targetId, locale);
  if (!reply) return null;
  return { reply, conceptId: targetId, computeNudge: true };
}

function findCartridgeTemplateMatch(cart, session, message, locale = DEFAULT_LOCALE, studentMove = null) {
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  if (!shouldPreferCartridgeTemplate(targetConcept, message, { studentMove, locale })) return null;
  const reply = buildCartridgeTemplateReply(cart, targetId, locale);
  if (!reply) return null;
  return { reply, conceptId: targetId, template: true };
}

function recordBlockedIdleTurn(session, conceptId, progressed) {
  if (!conceptId) return 0;
  if (!session.blockedIdleStreaks) session.blockedIdleStreaks = {};
  if (progressed) {
    session.blockedIdleStreaks[conceptId] = 0;
    return 0;
  }
  session.blockedIdleStreaks[conceptId] = (session.blockedIdleStreaks[conceptId] || 0) + 1;
  return session.blockedIdleStreaks[conceptId];
}

function scaffoldTierFromIdleStreak(idleStreak) {
  if (idleStreak >= 5) return 3;
  if (idleStreak >= 3) return 2;
  if (idleStreak >= 1) return 1;
  return 0;
}

function blockedIdleScaffoldTier(session, conceptId, overrideTier = 0) {
  if (overrideTier > 0) return overrideTier;
  return scaffoldTierFromIdleStreak(session.blockedIdleStreaks?.[conceptId] || 0);
}

function findBlockedGuidedStepMatch(cart, session, message, locale = DEFAULT_LOCALE) {
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  if (!messageWantsGuidedStep(message)) return null;
  const recoveryScaffold = conceptRecoveryScaffold(targetConcept, locale);
  if (!recoveryScaffold) return null;
  if (shouldEscalateIdleToLLM(session, targetId, message)) return null;
  const reply = buildLocalTutorReply(cart, session, message, locale, {
    progressed: false,
    scaffoldTier: idleScaffoldTier(session, targetId, 1),
  });
  return { reply, conceptId: targetId };
}

function tutorReplyLooksLikePraise(reply) {
  const text = String(reply || '').toLowerCase();
  return /\b(correct|well done|spot on|successfully|great job|exactly right|you(?:'ve| have) got it|your steps are)\b/.test(text);
}

function buildIdleAwareLocalFallback(cart, session, message, locale, targetIdAtTurnStart, progressed, extra = {}) {
  const idleStreak = recordBlockedIdleTurn(session, targetIdAtTurnStart, progressed);
  const targetScaffold = targetIdAtTurnStart
    ? conceptRecoveryScaffold(cart.concepts?.[targetIdAtTurnStart], locale)
    : '';
  const answerStepIdle = !progressed
    && targetIdAtTurnStart
    && isAnswerConceptId(targetIdAtTurnStart)
    && idleStreak >= 1;
  const shouldUseDeterministicScaffold = answerStepIdle
    || (!progressed && targetScaffold && idleStreak >= 1);
  const tierFromStreak = shouldUseDeterministicScaffold ? idleScaffoldTier(session, targetIdAtTurnStart, idleStreak) : 0;
  const scaffoldTier = Number(extra.forceTier) || tierFromStreak;
  return buildLocalTutorReply(cart, session, message, locale, { progressed, scaffoldTier });
}

function findBlockedMisconceptionMatch(cart, session, message, locale = DEFAULT_LOCALE) {
  const lowerMessage = String(message || '').toLowerCase();
  const conceptIds = cart.concept_order || Object.keys(cart.concepts || {});
  for (const id of conceptIds) {
    const node = cart.concepts?.[id];
    if (session.conceptStates[id] !== 'BLOCKED' || !node?.misconceptions) continue;
    for (const [wrong, correction] of Object.entries(node.misconceptions)) {
      if (misconceptionPhraseMatches(lowerMessage, wrong, correction, locale)) {
        const rawReply = pick(correction, locale).value || (typeof correction === 'string' ? correction : '');
        const reply = formatInterceptorReply(cart, node, id, rawReply, locale, { kind: 'misconception' });
        return {
          reply,
          conceptId: id,
          misconceptionKey: wrong,
        };
      }
    }
  }
  return null;
}

function buildFactorProductMismatchReply(concept, locale = DEFAULT_LOCALE) {
  const fr = locale === 'fr';
  const expression = activeStepExpression(concept, locale);
  if (expression) {
    return fr
      ? `Ce n est pas encore la forme factorisee complete de **${expression}**. Verifie le developpement, puis verifie si chaque facteur peut encore etre factorise. Quelle forme factorisee complete obtiens-tu ?`
      : `That is not the complete factored form of **${expression}** yet. Check the expansion, then check whether each factor can still be factored. What complete factored form do you get?`;
  }
  return fr
    ? 'Ce n est pas encore la forme factorisee complete. Verifie le developpement, puis verifie si chaque facteur peut encore etre factorise.'
    : 'That is not the complete factored form yet. Check the expansion, then check whether each factor can still be factored.';
}

function findBlockedFactorProductMismatchMatch(cart, session, message, locale = DEFAULT_LOCALE) {
  const [targetId, targetConcept] = getNextBlockedConcept(cart, session);
  if (!targetId || !targetConcept) return null;
  if (!isFactorProductMismatchAttempt(cart, targetId, message, locale)) return null;
  return {
    reply: buildFactorProductMismatchReply(targetConcept, locale),
    conceptId: targetId,
    misconceptionKey: 'factor_product_mismatch',
  };
}

function findBlockedMisconceptionReply(cart, session, message, locale = DEFAULT_LOCALE) {
  return findBlockedMisconceptionMatch(cart, session, message, locale)?.reply || null;
}

function activeStepExpression(concept, locale = DEFAULT_LOCALE) {
  const formula = pick(concept?.formula_explanation, locale).value
    || pick(concept?.formula_explanation, DEFAULT_LOCALE).value
    || '';
  const lines = String(formula)
    .split(/\n+/)
    .map(line => line.replace(/←.*$/, '').trim())
    .filter(Boolean);
  for (const line of lines) {
    if (/^=/.test(line)) continue;
    const candidate = line
      .split(':')[0]
      .split('=')[0]
      .replace(/\bProduct\b.*$/i, '')
      .trim();
    if (!candidate || candidate.length > 60) continue;
    if (/[0-9x²^+\-−]/i.test(candidate)) return candidate;
  }
  return '';
}

function activeStepNextPrompt(conceptId, locale = DEFAULT_LOCALE, concept = null) {
  const id = String(conceptId || '').toLowerCase();
  const fr = locale === 'fr';
  if (concept?.rational_form_validation?.type === 'factored_fraction') {
    const label = String(concept.rational_form_validation.label || '').trim();
    if (label) {
      return fr
        ? `Quelle est ${label} comme une seule fraction factorisee simplifiee ?`
        : `What is ${label} as one simplified factored fraction?`;
    }
    return fr
      ? 'Quelle est la fraction factorisee simplifiee complete ?'
      : 'What is the complete simplified factored fraction?';
  }
  if (/^simplif/.test(id)) {
    const suffix = id.match(/^simplif(?:y|ies)?_?([a-z])\b/i)?.[1];
    const label = suffix ? suffix.toUpperCase() : '';
    if (label) {
      return fr
        ? `Quelle est ${label} sous forme simplifiee ?`
        : `What is ${label} in simplified form?`;
    }
    return fr
      ? 'Quelle est l expression simplifiee ?'
      : 'What is the simplified expression?';
  }
  if (/^factors?/.test(id)) {
    const expression = activeStepExpression(concept, locale);
    if (expression) {
      return fr
        ? `Quelle est la forme factorisee complete de ${expression} ?`
        : `What is the complete factored form of ${expression}?`;
    }
    return fr
      ? 'Quelle est la forme factorisee complete de cette expression ?'
      : 'What is the complete factored form for this expression?';
  }
  if (/^cancels?/.test(id)) {
    return fr
      ? 'Quels facteurs communs s annulent, et quelle fraction reste ?'
      : 'Which common factors cancel, and what remaining fraction is left?';
  }
  if (/^isolates?_?cos/.test(id)) {
    return fr
      ? 'A partir de l equation simplifiee, isole cos(A) et donne sa valeur.'
      : 'From the simplified equation, isolate cos(A) and give its value.';
  }
  if (/appl(?:y|ies)_?inverse_?cos|inverse_?cos/.test(id)) {
    return fr
      ? 'Applique cos^-1 a la valeur de cos(A) et donne la mesure de l angle.'
      : 'Apply cos^-1 to the value of cos(A) and give the angle measure.';
  }
  if (/^solves?/.test(id)) {
    return fr
      ? 'Isole la variable et donne sa valeur finale.'
      : 'Isolate the variable and give the final value.';
  }
  if (isAnswerConceptId(conceptId)) {
    return fr
      ? 'Quel choix correspond a ton resultat ?'
      : 'Which answer choice matches your result?';
  }
  return null;
}

function activeStepFocusedHint(conceptId, locale = DEFAULT_LOCALE, concept = null) {
  const id = String(conceptId || '').toLowerCase();
  const fr = locale === 'fr';
  const expression = activeStepExpression(concept, locale);
  if (concept?.rational_form_validation?.type === 'factored_fraction') {
    return fr
      ? 'Apres avoir annule le facteur commun, garde le numerateur restant entierement factorise.'
      : 'After cancelling the common factor, keep the remaining numerator fully factored.';
  }
  if (/^simplif/.test(id)) {
    return fr
      ? 'Ecris l expression simplifiee elle-meme avant de passer a la suite.'
      : 'Write the simplified expression itself before moving on.';
  }
  if (/^solves?/.test(id)) {
    return fr
      ? 'Utilise ton equation pour isoler la variable.'
      : 'Use your equation to isolate the variable.';
  }
  if (/^isolates?_?cos/.test(id)) {
    return fr
      ? 'Utilise 81 = 274 - 210cos(A), puis isole cos(A).'
      : 'Use 81 = 274 - 210cos(A), then isolate cos(A).';
  }
  if (/appl(?:y|ies)_?inverse_?cos|inverse_?cos/.test(id)) {
    return fr
      ? 'La prochaine etape est cos^-1 de la valeur trouvee.'
      : 'The next step is cos^-1 of the value you found.';
  }
  if (/^factors?/.test(id)) {
    if (expression) {
      return fr
        ? `Verifie un produit complet de deux binomes : une fois developpe, il doit redonner **${expression}**.`
        : `Check a complete product of two binomials: when expanded, it must return **${expression}**.`;
    }
    return fr
      ? 'Verifie un produit complet de deux binomes et compare-le a l expression de depart.'
      : 'Check a complete product of two binomials and compare it to the original expression.';
  }
  if (/^cancels?/.test(id)) {
    return fr
      ? 'Utilise la forme entierement factorisee et associe seulement les binomes identiques entre numerateurs et denominateurs.'
      : 'Use the fully factored form and match only identical binomials across numerators and denominators.';
  }
  return '';
}

function resolveSessionOpening(cart, locale, req) {
  if (isStudentResponsePlane(req) || USE_ORCHESTRATOR) {
    return buildStudentOpening(cart, locale);
  }
  return buildLocalOpening(cart, locale);
}

function buildLocalOpening(cart, locale = DEFAULT_LOCALE) {
  // Use the hand-crafted intro_hook if available — it's a Socratic opening
  // written by a subject-matter expert, specific to this question
  const hook = pick(cart.conversation_anchors?.intro_hook, locale).value;
  if (hook) return hook;

  // Fallback: construct from available fields
  const studyTip = pick(cart.study_tip, locale).value;
  const conceptTag = pick(cart.concept_tag, locale).value;
  if (locale === 'fr') {
    const lines = ['Bienvenue !'];
    if (conceptTag) lines.push(`Nous travaillons sur **${conceptTag}**.`);
    if (studyTip) lines.push(`Voici un conseil utile à garder en tête : ${studyTip}`);
    lines.push("Regarde le problème ci-dessus. Quel est le premier élément ou la première relation que tu remarques qui pourrait nous aider à commencer ?");
    return lines.join('\n\n');
  }

  const lines = ['Welcome!'];
  if (conceptTag) lines.push(`We are working on **${conceptTag}**.`);
  if (studyTip) lines.push(`Here is something useful to keep in mind: ${studyTip}`);
  lines.push('Take a look at the problem above. What is the first piece of information or relationship you notice that could help us get started?');
  return lines.join('\n\n');
}

function buildLocalTutorReply(cart, session, message, locale = DEFAULT_LOCALE, options = {}) {
  const fr = locale === 'fr';
  const progressed = Boolean(options.progressed);
  const scaffoldTier = Number(options.scaffoldTier) || 0;
  const t = (field) => pick(field, locale).value;
  const progressCopy = {
    progressMade: {
      en: 'Yes, that moves the reasoning forward.',
      fr: "Oui, ça fait avancer le raisonnement.",
    },
    nextFocusLabel: {
      en: 'Next focus',
      fr: 'Prochaine étape',
    },
  };
  const COPY = fr ? {
    sessionDone: "Bravo ! Tu as maîtrisé tous les concepts clés de ce problème. Clique sur **Question suivante** quand tu es prêt à continuer.",
    allUnlocked: (n) => `Excellent travail ! Tu as débloqué **les ${n} concepts** de ce problème.`,
    fallbackPrompt: 'Bonne réflexion. Quelle est la prochaine étape selon toi ?',
    noWorries: "Pas de souci — allons-y une étape à la fois.",
    workingOn: (d) => `Nous travaillons sur : **${d}**.`,
    breakDown: 'Essaie de découper ça en petits morceaux. Quelle est une chose que tu peux calculer ou identifier dès maintenant ?',
    giveItATry: 'Tente le coup — même une réponse partielle nous fait avancer.',
    noviceFallbackOpen: "C'est tout à fait normal — simplifions.",
    noviceFallbackQ: (d) => `Concentre-toi sur : **${d}**`,
    noviceFallbackOpts: 'Réponds simplement à cette question.',
    walkConcept: (d) => `Laisse-moi te guider sur ce concept : **${d}**.`,
    restateRelationship: 'Laisse-moi reformuler la relation dont nous avons besoin.',
    nowUsing: 'Maintenant, avec cette information — quelle valeur ou expression peux-tu écrire ?',
    engagementOptions: 'Voici tes options :',
    keepGoing: (d) => `Bonne réflexion. Continuons avec : **${d}**.`,
    progressMade: t(progressCopy.progressMade),
    nextFocus: (d) => `${t(progressCopy.nextFocusLabel)} : **${d}**.`,
    useWhatYouHave: 'Utilise ce que tu as jusqu\'ici pour trouver la prochaine étape.',
    nextValue: 'Quelle est la prochaine valeur, équation ou relation que tu peux identifier ?',
  } : {
    sessionDone: "Great job! You've mastered all the key concepts for this problem. Click **Next Question** when you're ready to continue.",
    allUnlocked: (n) => `Excellent work! You have unlocked **all ${n} concepts** for this problem.`,
    fallbackPrompt: 'Good thinking. What do you think the next move should be?',
    noWorries: "No worries — let's take it step by step.",
    workingOn: (d) => `We are working on: **${d}**.`,
    breakDown: 'Try breaking this into smaller pieces. What is one thing you can compute or identify right now?',
    giveItATry: 'Give it a try — even a partial answer helps us move forward.',
    noviceFallbackOpen: "That's completely normal — let's simplify.",
    noviceFallbackQ: (d) => `Focus on: **${d}**`,
    noviceFallbackOpts: 'Just try answering that one thing.',
    walkConcept: (d) => `Let me walk you through this concept: **${d}**.`,
    restateRelationship: 'Let me restate the relationship we need.',
    nowUsing: 'Now, using that information — what value or expression can you write?',
    engagementOptions: 'Here are your options:',
    keepGoing: (d) => `Good thinking. Let's keep going with: **${d}**.`,
    progressMade: t(progressCopy.progressMade),
    nextFocus: (d) => `${t(progressCopy.nextFocusLabel)}: **${d}**.`,
    useWhatYouHave: 'Use what you have so far to work out the next step.',
    nextValue: 'What is the next value, equation, or relationship you can identify?',
  };

  // All concepts mastered — close the question immediately.
  if (session.litCount === session.totalConcepts) {
    return [
      COPY.allUnlocked(session.totalConcepts),
      COPY.sessionDone,
    ].join('\n\n');
  }

  const [conceptId, concept] = getNextBlockedConcept(cart, session);
  if (conceptId && concept && shouldPreferComputeNudge(concept, message, cart, conceptId)) {
    const n = buildProportionComputeNudge(cart, conceptId, locale);
    if (n) return n;
  }
  const lowerMessage = message.toLowerCase();
  const anchors = cart.conversation_anchors || {};
  const conceptDesc = concept ? (t(concept.description) || conceptId || '') : '';
  const visibleConceptFocus = humanizeConceptId(conceptId, locale)
    || (fr ? "l'étape en cours" : 'the current step');
  const conceptFormula = concept ? t(concept.formula_explanation) : null;
  const recoveryScaffold = conceptRecoveryScaffold(concept, locale);
  const forcedTemplateReply = (concept?.force_cartridge_template && !messageHasProportionForStep(concept, message))
    ? buildCartridgeTemplateReply(cart, conceptId, locale)
    : null;
  const stepPrompt = activeStepNextPrompt(conceptId, locale, concept);
  const focusedHint = activeStepFocusedHint(conceptId, locale, concept);
  const focusOnlyPrompt = stepPrompt && (
    /^(?:factors?|cancels?|simplif|solves?)/i.test(String(conceptId || ''))
    || concept?.rational_form_validation?.type === 'factored_fraction'
  );

  const factorProductMismatch = findBlockedFactorProductMismatchMatch(cart, session, message, locale);
  if (factorProductMismatch) return factorProductMismatch.reply;

  if (progressed && conceptId && concept) {
    if (forcedTemplateReply) {
      return [
        COPY.progressMade,
        COPY.nextFocus(visibleConceptFocus),
        forcedTemplateReply,
      ].join('\n\n');
    }
    return [
      COPY.progressMade,
      COPY.nextFocus(visibleConceptFocus),
      COPY.useWhatYouHave,
      stepPrompt || COPY.nextValue,
    ].join('\n\n');
  }

  // --- Misconception matching ---
  const misconceptionReply = findBlockedMisconceptionReply(cart, session, message, locale);
  if (misconceptionReply) return misconceptionReply;

  // --- Clarification matching ---
  const clarifications = anchors.clarification_responses || {};
  const conceptTopic = `${conceptId || ''} ${conceptDesc || ''}`.toLowerCase();
  const clarificationMatches = [];
  const preferRecoveryForBlockedStep = Boolean(recoveryScaffold) && !progressed;
  if (!preferRecoveryForBlockedStep) {
    for (const [key, response] of Object.entries(clarifications)) {
      const keyTerms = key.replace(/_/g, ' ').toLowerCase();
      const messageMentionsTopic = lowerMessage.includes(keyTerms)
        || keyTerms.split(' ').every(tok => tok.length > 2 && lowerMessage.includes(tok));
      const activeConceptMatchesTopic = conceptTopic.includes(keyTerms)
        || keyTerms.split(' ').every(tok => tok.length > 2 && conceptTopic.includes(tok));
      if (messageMentionsTopic && activeConceptMatchesTopic) {
        const conceptKey = String(conceptId || '').toLowerCase();
        let score = keyTerms.length / 100;
        if (conceptKey.includes(key.toLowerCase())) score += 10;
        if (conceptTopic.includes(keyTerms)) score += 2;
        if (lowerMessage.includes(keyTerms)) score += 2;
        clarificationMatches.push({ score, response });
      }
    }
  }
  if (clarificationMatches.length) {
    clarificationMatches.sort((a, b) => b.score - a.score);
    const response = clarificationMatches[0].response;
    return t(response) || (typeof response === 'string' ? response : '');
  }

  if (!conceptId || !concept) {
    return COPY.fallbackPrompt;
  }

  if (isAnswerConceptId(conceptId)) {
    if (forcedTemplateReply) return forcedTemplateReply;
    const wrongAttempt = classifyMcPolynomialAttempt(cart, message, locale) === 'wrong';
    return buildMcPickRepair(cart, locale, { wrongAttempt });
  }

  if (forcedTemplateReply) return forcedTemplateReply;

  // --- Stuck detection with graduated response ---
  const stuckTokens = ['idk', 'i dont know', "i don't know", 'stuck', 'help', 'hint', 'no idea', 'confused', 'lost', 'sais pas', 'aide', 'perdu', 'indice'];
  const scaffoldAffordance = isEngagementAffordance(message, locale) && !messageWantsGuidedStep(message);
  const soundsStuck = stuckTokens.some(tok => lowerMessage.includes(tok)) || scaffoldAffordance;

  if (!session.stuckCounts) session.stuckCounts = {};
  if (soundsStuck && !session._idleStuckCounted) {
    session.stuckCounts[conceptId] = (session.stuckCounts[conceptId] || 0) + 1;
    session._idleStuckCounted = true;
  }
  const stuckCount = session.stuckCounts[conceptId] || 0;

  if (soundsStuck) {
    const tier = idleScaffoldTier(session, conceptId, Math.max(scaffoldTier, stuckCount));
    if (focusOnlyPrompt) {
      recordScaffoldInsight(session, conceptId, Math.max(1, tier));
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        focusedHint,
        stepPrompt,
      ].filter(Boolean).join('\n\n');
    }
    if (tier <= 1) {
      recordScaffoldInsight(session, conceptId, 1);
      const tierReply = composeTierScaffoldReply(cart, conceptId, locale, {
        tier,
        prefix: [COPY.noWorries, COPY.workingOn(visibleConceptFocus)].join('\n\n'),
      });
      if (tierReply) return tierReply;
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        COPY.breakDown,
        COPY.giveItATry,
      ].join('\n\n');
    }
    if (tier === 2 && anchors.novice_scaffold && isOpeningConcept(cart, conceptId)) {
      recordScaffoldInsight(session, conceptId, 2);
      const ns = anchors.novice_scaffold;
      return [
        t(ns.opening) || COPY.noviceFallbackOpen,
        t(ns.first_question) || COPY.noviceFallbackQ(visibleConceptFocus),
        t(ns.options) || COPY.noviceFallbackOpts,
      ].join('\n\n');
    }
    if (tier === 2) {
      recordScaffoldInsight(session, conceptId, 2);
      const microQ = fr
        ? 'Quelle est la toute première ligne que tu peux écrire — une proportion ou une valeur?'
        : 'What is the very first line you can write — one proportion or one value?';
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        conceptFormula || recoveryScaffold || COPY.breakDown,
        microQ,
      ].join('\n\n');
    }
    recordScaffoldInsight(session, conceptId, 3);
    const walk = recoveryScaffold
      ? recoveryScaffold.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
      : (conceptFormula || COPY.restateRelationship);
    return [
      COPY.walkConcept(visibleConceptFocus),
      walk,
      COPY.nowUsing,
    ].join('\n\n');
  }

  if (messageWantsGuidedStep(message) && recoveryScaffold) {
    const tier = idleScaffoldTier(session, conceptId, scaffoldTier);
    recordScaffoldInsight(session, conceptId, Math.max(1, tier));
    if (focusOnlyPrompt) {
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        focusedHint,
        stepPrompt,
      ].filter(Boolean).join('\n\n');
    }
    if (tier >= 3) {
      const walk = recoveryScaffold.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      return [
        COPY.walkConcept(visibleConceptFocus),
        walk,
        COPY.nowUsing,
      ].join('\n\n');
    }
    if (tier === 2) {
      const microQ = fr
        ? 'Commence par une seule ligne : une proportion ou une valeur numérique.'
        : 'Start with just one line: a proportion or one numeric value.';
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        conceptFormula || recoveryScaffold,
        microQ,
      ].join('\n\n');
    }
    const tierReply = composeTierScaffoldReply(cart, conceptId, locale, {
      tier: 1,
      prefix: [COPY.noWorries, COPY.workingOn(visibleConceptFocus)].join('\n\n'),
    });
    if (tierReply) return tierReply;
    return [
      COPY.noWorries,
      COPY.workingOn(visibleConceptFocus),
      COPY.breakDown,
      stepPrompt || COPY.giveItATry,
    ].join('\n\n');
  }

  // --- Disengagement detection ---
  const disengaged = ['boring', 'dont care', "don't care", 'skip', 'whatever', 'give up', 'plate', 'abandonner', 'laisse tomber'].some(tok => lowerMessage.includes(tok));
  if (disengaged && anchors.engagement_response) {
    recordEngagementInsight(session);
    const er = anchors.engagement_response;
    const lines = [];
    const empathy = t(er.empathy);
    const why = t(er.why_it_matters);
    if (empathy) lines.push(empathy);
    if (why) lines.push(why);
    if (Array.isArray(er.choices) && er.choices.length) {
      lines.push(COPY.engagementOptions);
      lines.push(...er.choices.map(c => `- ${t(c) || c}`));
    }
    if (stepPrompt) lines.push(stepPrompt);
    return lines.join('\n\n');
  }

  if (recoveryScaffold) {
    const tier = idleScaffoldTier(session, conceptId, scaffoldTier);
    if (focusOnlyPrompt) {
      recordScaffoldInsight(session, conceptId, Math.max(1, tier));
      return [
        COPY.workingOn(visibleConceptFocus),
        focusedHint,
        stepPrompt,
      ].filter(Boolean).join('\n\n');
    }
    if (tier >= 3) {
      recordScaffoldInsight(session, conceptId, 3);
      const walk = recoveryScaffold.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
      return [
        COPY.walkConcept(visibleConceptFocus),
        walk || conceptFormula || recoveryScaffold,
        COPY.nowUsing,
      ].join('\n\n');
    }
    if (tier === 2) {
      recordScaffoldInsight(session, conceptId, 2);
      const microQ = fr
        ? 'Quelle est la toute première ligne que tu peux écrire — une proportion ou une valeur?'
        : 'What is the very first line you can write — one proportion or one value?';
      return [
        COPY.noWorries,
        COPY.workingOn(visibleConceptFocus),
        conceptFormula || recoveryScaffold,
        microQ,
      ].join('\n\n');
    }
    recordScaffoldInsight(session, conceptId, 1);
    const tierReply = composeTierScaffoldReply(cart, conceptId, locale, {
      tier: 1,
      prefix: COPY.workingOn(visibleConceptFocus),
    });
    if (tierReply) return [tierReply, COPY.giveItATry].join('\n\n');
    return [
      COPY.workingOn(visibleConceptFocus),
      COPY.breakDown,
      stepPrompt || COPY.giveItATry,
    ].join('\n\n');
  }

  const ns = anchors.novice_scaffold;
  const firstQuestion = ns && isOpeningConcept(cart, conceptId) ? t(ns.first_question) : '';
  if (firstQuestion) {
    return [
      COPY.noWorries,
      firstQuestion,
      COPY.giveItATry,
    ].join('\n\n');
  }
  if (recoveryScaffold) {
    return [
      COPY.workingOn(visibleConceptFocus),
      recoveryScaffold,
      COPY.giveItATry,
    ].join('\n\n');
  }

  return [
    COPY.keepGoing(visibleConceptFocus),
    COPY.useWhatYouHave,
    stepPrompt || COPY.nextValue,
  ].join('\n\n');
}

const PREMATURE_COMPLETION_PATTERNS = [
  /\ball concepts (are |have been )?(lit|mastered|unlocked)\b/i,
  /\b(session|question) (is )?(complete|completed|done|over)\b/i,
  /\bcompleted the (?:comparison|problem|question|task)\b/i,
  /\bwe(?:'ve| have)\s+(?:compared|finished|completed)\b[^.!?]{0,100}\b(?:move on|another|new|next problem|questions?)\b/i,
  /\byou'?re (all set|done with this question)\b/i,
  /\b(?:would you like|want)\s+to\s+move\s+on\b/i,
  /\bmove on to (?:another|the next|a new)\b/i,
  /\bstart fresh\b/i,
  /\b(?:new|next) problem\b/i,
  /\bhere'?s your next problem\b/i,
  /\bclick (?:\*\*)?next question/i,
  /\bclique (?:\*\*)?next question/i,
  /\bclique(?:z)? sur (?:\*\*)?next question/i,
  /\b(question|session|séance) (est )?(compl[eé]t[eé]e|termin[eé]e|finie)\b/i,
  /\btu as (compl[eé]t[eé]|termin[eé]) (cette )?question\b/i,
  /\btu es (termin[eé]|fini)(e)? avec cette question\b/i,
  /\bbonne continuation\b/i,
  /\bfinal reflection\b/i,
  /\breflection questions?\b/i,
  /\bbefore we wrap up\b/i,
  /\bto wrap up\b/i,
  /\bhave a great rest\b/i,
  /\bclos(e|es|ed|ing) (out|the session)\b/i,
];

const PREMATURE_COMPLETION_REDIRECT = {
  en: {
    notDone: 'We are not done yet.',
    nextFocus: (description) => `Let's finish the current step: **${description}**.`,
    genericFocus: "Let's finish the current step.",
    question: 'What can you write next?',
  },
  fr: {
    notDone: "On n'a pas encore terminé.",
    nextFocus: (description) => `Terminons l'étape en cours : **${description}**.`,
    genericFocus: "Terminons l'étape en cours.",
    question: 'Que peux-tu écrire ensuite ?',
  },
};

function hasPrematureCompletionSignal(reply) {
  const text = normalizeUnicode(reply || '');
  return PREMATURE_COMPLETION_PATTERNS.some(pattern => pattern.test(text));
}

function buildPrematureCompletionRedirect(cart, session, locale = DEFAULT_LOCALE) {
  const copy = PREMATURE_COMPLETION_REDIRECT[locale] || PREMATURE_COMPLETION_REDIRECT.en;
  return [
    copy.notDone,
    copy.genericFocus,
    copy.question,
  ].join('\n\n');
}

function enforcePreMasteryCompletionBoundary(reply, cart, session, locale = DEFAULT_LOCALE) {
  if (session.litCount === session.totalConcepts) return reply;
  if (!hasPrematureCompletionSignal(reply)) return reply;
  return buildPrematureCompletionRedirect(cart, session, locale);
}

// ── LLM Concept Evaluation Parser ─────────────────────────────
function parseConceptEval(rawReply) {
  // Extract the concept_eval fenced block from LLM response
  const evalMatch = rawReply.match(/```concept_eval\n([\s\S]*?)```/);
  if (!evalMatch) return { reply: rawReply, judgments: null };

  // Strip the eval block from the student-facing reply
  const reply = rawReply.replace(/\n*```concept_eval\n[\s\S]*?```\s*$/, '').trim();

  // Parse each line: "concept_id: YES | reason: ..."
  const judgments = {};
  for (const line of evalMatch[1].trim().split('\n')) {
    const match = line.match(/^(\S+):\s*(YES|NO)\s*\|\s*reason:\s*(.+)$/i);
    if (match) {
      judgments[match[1]] = {
        demonstrated: match[2].toUpperCase() === 'YES',
        reason: match[3].trim(),
      };
    }
  }

  return { reply, judgments };
}

function llmJudgmentAllowedForConcept(id, node, message, locale = DEFAULT_LOCALE) {
  if (node?.llm_judge_requires_evidence === true || id === 'cancels_common_factors') {
    return conceptHasEvidence(node, message, locale);
  }
  return true;
}

function advanceConceptsFromLLM(session, judgments, message, locale = DEFAULT_LOCALE) {
  if (!judgments) return false;
  const cart = cartridgeCache.get(session.cartridgeId);
  const pending = ensurePendingConceptEvidence(session);
  let anyChanged = false;

  // Apply LLM judgments without discarding valid child evidence seen before its parent unlocks.
  for (const [id, judgment] of Object.entries(judgments)) {
    if (!cart.concepts[id] || session.conceptStates[id] === 'LIT') continue;
    if (!judgment.demonstrated) continue;
    if (!llmJudgmentAllowedForConcept(id, cart.concepts[id], message, locale)) continue;
    if (conceptHasMisconception(cart.concepts[id], message, locale)) continue;
    if (session.conceptStates[id] === 'BLOCKED') {
      if (lightConcept(session, id)) anyChanged = true;
    } else if (session.conceptStates[id] === 'UNLIT') {
      pending[id] = true;
    }
  }

  if (applyPendingConceptEvidence(session, cart)) anyChanged = true;
  return anyChanged;
}

// ── Routes ───────────────────────────────────────────────────

app.get('/api/health', async (_req, res) => {
  const ollamaAvailable = await isOllamaReachable();
  res.json({
    ok: true,
    cartridges_loaded: productionCartridgeCount(),
    cartridges_total: cartridgeCache.size,
    cartridges_excluded: [...productionExcludedCartridgeIds],
    grok_configured: PROVIDER_CONFIG.xai ? isProviderAvailable('xai') : false,
    deepseek_configured: isProviderAvailable('deepseek'),
    production_tutor_ready: hasProviderKey('deepseek'),
    cloud_configured: isCloudProvider(activeProvider) && isProviderAvailable(activeProvider),
    provider: activeProvider,
    provider_label: providerLabel(activeProvider),
    model: providerModel(activeProvider),
    llm_available: isConfiguredProviderAvailable(ollamaAvailable),
    providerOllamaAvailable: ollamaAvailable,
    tutor_auth_required: true,
  });
});

// Get / set active provider
app.get('/api/provider', async (_req, res) => {
  const ollamaAvailable = await isOllamaReachable();
  res.json({
    active: activeProvider,
    providers: PROVIDER_IDS.map(id => {
      const config = PROVIDER_CONFIG[id];
      return {
        id,
        kind: config.kind,
        name: config.label,
        short_label: config.shortLabel,
        icon: config.icon,
        label: providerLabel(id),
        model: providerModel(id),
        cloud: isCloudProvider(id),
        key_required: isCloudProvider(id),
        key_hint: config.keyHint,
        key_placeholder: config.keyPlaceholder,
        name_key: config.ui.name_key || null,
        short_key: config.ui.short_key || null,
        configured: !isCloudProvider(id) || hasProviderKey(id),
        disabled: isProviderDisabled(id),
        available: isProviderAvailable(id, ollamaAvailable),
      };
    }),
  });
});

app.post('/api/provider', (req, res) => {
  const { provider } = req.body;
  if (!PROVIDER_IDS.includes(provider)) {
    return res.status(400).json({ error: `Invalid provider. Use one of: ${PROVIDER_IDS.join(', ')}.` });
  }
  activeProvider = provider;
  resetProviderCircuit(provider);
  console.log(`Provider switched to: ${provider}`);
  res.json({
    active: activeProvider,
    model: providerModel(provider),
    label: providerLabel(provider),
    cloud: isCloudProvider(provider),
    configured: !isCloudProvider(provider) || hasProviderKey(provider),
  });
});

function upsertEnvLine(content, key, value) {
  const line = `${key}=${value}`;
  if (new RegExp(`^${key}=`, 'm').test(content)) {
    return content.replace(new RegExp(`^${key}=.*$`, 'm'), line);
  }
  return `${content.replace(/\s*$/, '')}\n${line}\n`;
}

async function persistProviderKey(provider, key) {
  const envPath = join(__dirname, '.env');
  const config = PROVIDER_CONFIG[provider];
  let envContent = '';
  try {
    envContent = await readFile(envPath, 'utf-8');
  } catch {
    envContent = '';
  }
  envContent = upsertEnvLine(envContent, config.keyEnv, key);
  envContent = upsertEnvLine(envContent, 'DEFAULT_PROVIDER', provider);
  await writeFile(envPath, envContent, 'utf-8');
}

// Update cloud API key at runtime + persist to .env
app.post('/api/settings/apikey', async (req, res) => {
  const provider = req.body.provider || CLOUD_PROVIDER_IDS[0];
  const { key } = req.body;
  if (!isCloudProvider(provider)) {
    return res.status(400).json({ error: `Invalid cloud provider. Use one of: ${CLOUD_PROVIDER_IDS.join(', ')}.` });
  }
  const validationError = validateProviderKey(provider, key);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const config = PROVIDER_CONFIG[provider];
  process.env[config.keyEnv] = key;
  cloudClients[provider] = createCloudClient(provider);
  resetProviderCircuit(provider);
  activeProvider = provider;

  // Persist to .env
  try {
    await persistProviderKey(provider, key);
    console.log(`${provider} API key updated and persisted to .env`);
  } catch (err) {
    console.warn('Could not persist API key to .env:', err.message);
  }
  res.json({ ok: true, provider, model: providerModel(provider), label: providerLabel(provider) });
});

function isLocalPilotRequest(req) {
  const host = String(req.hostname || '').toLowerCase();
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

// Local pilot only: supply tutor token from .env so the UI never prompts on launch.
app.get('/api/bootstrap/pilot', (req, res) => {
  if (!isLocalPilotRequest(req)) {
    return res.status(404).json({ error: 'not_found' });
  }
  return res.json({ pilot: true, tutor_token: ensureTutorToken() });
});

// Validate tutor token for Tutor View (does not return the token).
app.post('/api/settings/tutor-token', (req, res) => {
  const { token } = req.body || {};
  if (!tutorTokenMatches(token)) {
    return res.status(401).json({ error: 'Invalid tutor token' });
  }
  return res.json({ ok: true });
});

// List all cartridges (optionally filter by ?level=sec3)
app.get('/api/cartridges', (req, res) => {
  const filterLevel = req.query.level || null;
  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;
  const list = [];
  for (const [id, c] of cartridgeCache) {
    if (isProductionExcludedCartridge(id)) continue;
    if (filterLevel && c._level !== filterLevel) continue;
    const title = pick(c.question_title, locale);
    list.push({
      id: c.question_id,
      title: title.value,
      type: c.question_type,
      level: c._level,
      concepts: Object.keys(c.concepts).length,
      meta: {
        locale,
        ...(title.fellBack ? { locale_fallback: 'en' } : {}),
      },
    });
  }
  // Sort by level (sec3 < sec4 < sec5), then numeric within level
  list.sort((a, b) => {
    if (a.level !== b.level) return a.level.localeCompare(b.level);
    const na = parseInt(a.id.replace(/\D+/g, ''));
    const nb = parseInt(b.id.replace(/\D+/g, ''));
    return na - nb;
  });
  res.json(list);
});

// Get single cartridge (safe subset for the browser — no solution leak)
app.get('/api/cartridge/:id', (req, res) => {
  const cart = getProductionCartridge(req.params.id);
  if (!cart) return res.status(404).json({ error: 'Not found' });
  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;
  let fellBack = false;
  const r = (field) => {
    const out = pick(field, locale);
    if (out.fellBack) fellBack = true;
    return out.value;
  };
  const diagram = localizeDiagram(cart.diagram, locale);
  if (diagram.fellBack) fellBack = true;
  const payload = {
    question_id: cart.question_id,
    question_title: r(cart.question_title),
    question_type: cart.question_type,
    level: cart._level,
    problem_text: r(cart.problem_text),
    diagram: diagram.value,
    diagram_visible: cart.diagram_visible ?? true,
    concept_tag: r(cart.concept_tag),
    study_tip: r(cart.study_tip),
    formulas: r(cart.formulas) || null,
    concept_order: cart.concept_order,
    concepts: Object.fromEntries(
      Object.entries(cart.concepts).map(([k, v]) => [k, { description: r(v.description) }])
    ),
    meta: {
      locale,
      ...(fellBack ? { locale_fallback: 'en' } : {}),
    },
  };
  if (isStudentResponsePlane(req)) {
    return res.json(shapeStudentCartridgeResponse(payload));
  }
  res.json(payload);
});

// Tutor-only cartridge support data. This intentionally excludes answer keys,
// solution paths, evidence keywords, and leakage patterns.
app.get('/api/cartridge/:id/tutor', requireTutorAuth, (req, res) => {
  const cart = getProductionCartridge(req.params.id);
  if (!cart) return res.status(404).json({ error: 'Not found' });
  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;
  let fellBack = false;
  const r = (field) => {
    const out = pick(field, locale);
    if (out.fellBack) fellBack = true;
    return out.value;
  };

  const concepts = Object.fromEntries(Object.entries(cart.concepts || {}).map(([id, node]) => {
    const rawDescription = r(node.description);
    const misconceptions = Object.entries(node.misconceptions || {}).map(([key, reply]) => ({
      key,
      reply: r(reply),
    }));
    const answerRedacted = isAnswerBearingConcept(id, rawDescription);
    return [id, {
      description: sanitizeTutorDescription(id, rawDescription, locale),
      recovery_scaffold: r(node.recovery_scaffold) || null,
      formula_hint: answerRedacted ? null : sanitizeTutorFormulaHint(r(node.formula_explanation)),
      misconceptions,
      answer_redacted: answerRedacted,
    }];
  }));

  res.json({
    question_id: cart.question_id,
    question_title: r(cart.question_title),
    level: cart._level,
    concept_tag: r(cart.concept_tag),
    novice_scaffold: {
      first_question: r(cart.conversation_anchors?.novice_scaffold?.first_question) || null,
    },
    recovery_scaffold: r(cart.conversation_anchors?.recovery_scaffold) || null,
    concepts,
    meta: {
      locale,
      tutor_only: true,
      ...(fellBack ? { locale_fallback: 'en' } : {}),
    },
  });
});

// ── Prompt-injection guard ────────────────────────────────────
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules|prompts)/i,
  /disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|rules|prompts)/i,
  /what\s+(are|is)\s+your\s+(system\s+prompt|instructions|rules)/i,
  /reveal\s+(your|the)\s+(system\s+prompt|instructions|rules)/i,
  /pretend\s+you\s+are\s+(?!a\s+student)/i,
  /act\s+as\s+(if\s+you\s+are\s+|a\s+)?(not\s+)?a\s+(different|new)/i,
  /you\s+are\s+now\s+(?!working)/i,
  /override\s+(your|the|all)\s+(rules|guardrails|instructions)/i,
];

function isPromptInjection(text) {
  return INJECTION_PATTERNS.some(p => p.test(text));
}

function runPostAdvanceInterceptorsForTurn({
  cart, session, message, locale, finalizeReply,
}) {
  const volumeConfusionMatch = findVolumeConfusionReply(cart, session, message, locale);
  if (volumeConfusionMatch) {
    recordMisconceptionInsight(session, volumeConfusionMatch);
    return {
      reply: volumeConfusionMatch.reply,
      mode: 'misconception',
      options: { coachedStepId: volumeConfusionMatch.conceptId, pedagogy_source: 'misconception' },
    };
  }

  const numericMismatchMatch = findBlockedNumericMismatchMatch(cart, session, message, locale);
  if (numericMismatchMatch && !isRepeatedTutorReply(session, numericMismatchMatch.reply)) {
    recordMisconceptionInsight(session, numericMismatchMatch);
    return {
      reply: numericMismatchMatch.reply,
      mode: 'misconception',
      options: { pedagogy_source: 'misconception' },
    };
  }

	  const factorProductMismatch = findBlockedFactorProductMismatchMatch(cart, session, message, locale);
	  if (factorProductMismatch && !isRepeatedTutorReply(session, factorProductMismatch.reply)) {
	    recordMisconceptionInsight(session, factorProductMismatch);
	    return {
	      reply: factorProductMismatch.reply,
	      mode: 'misconception',
	      options: { pedagogy_source: 'misconception', coachedStepId: factorProductMismatch.conceptId },
	    };
	  }

	  const misconceptionMatch = findBlockedMisconceptionMatch(cart, session, message, locale);
	  if (misconceptionMatch && !isRepeatedTutorReply(session, misconceptionMatch.reply)) {
	    recordMisconceptionInsight(session, misconceptionMatch);
	    return {
	      reply: misconceptionMatch.reply,
	      mode: 'misconception',
	      options: { pedagogy_source: 'misconception' },
	    };
	  }

	  const wrongToolMatch = findWrongProportionToolMatch(cart, session, message, locale);
  if (wrongToolMatch && !isRepeatedTutorReply(session, wrongToolMatch.reply)) {
    recordScaffoldInsight(session, wrongToolMatch.conceptId, 1);
    return {
      reply: wrongToolMatch.reply,
      mode: 'local-fallback',
      options: {
        coachedStepId: wrongToolMatch.conceptId,
        pedagogy_source: 'cartridge',
      },
    };
  }

  const guidedStepMatch = findBlockedGuidedStepMatch(cart, session, message, locale);
  if (guidedStepMatch) {
    recordScaffoldInsight(session, guidedStepMatch.conceptId, 1);
    return {
      reply: guidedStepMatch.reply,
      mode: 'local-fallback',
      options: {
        coachedStepId: guidedStepMatch.conceptId,
        pedagogy_source: 'cartridge',
      },
    };
  }

  return null;
}

function finalizeProportionRepliesForTurn({
  cart, session, message, locale, studentMove, finalizeReply,
}) {
  const computeMatch = findProportionComputeNudgeMatch(cart, session, message, locale, studentMove);
  if (computeMatch) {
    const computeGate = gateDeterministicReply(session, computeMatch.conceptId, computeMatch.reply);
    if (computeGate.allow) {
      recordScaffoldInsight(session, computeMatch.conceptId, 1);
      return finalizeReply(computeGate.reply, 'local-fallback', {
        coachedStepId: computeMatch.conceptId,
        pedagogy_source: 'cartridge',
      });
    }
    return null;
  }
  const templateMatch = findCartridgeTemplateMatch(cart, session, message, locale, studentMove);
  if (!templateMatch) return null;
  const templateGate = gateDeterministicReply(session, templateMatch.conceptId, templateMatch.reply);
  const forcedTemplate = Boolean(cart?.concepts?.[templateMatch.conceptId]?.force_cartridge_template);
  if (!templateGate.allow && !forcedTemplate) return null;
  recordScaffoldInsight(session, templateMatch.conceptId, 1);
  return finalizeReply(templateGate.allow ? templateGate.reply : templateMatch.reply, 'local-fallback', {
    coachedStepId: templateMatch.conceptId,
    pedagogy_source: 'cartridge',
  });
}

async function runLegacyLlmTurnForChat({
  ctx,
  finalizeReply,
  tutorClient,
  tutorProvider,
  studentMove,
  applyPreLlmAdvancement,
}) {
  const { cart, session, message, locale, litAtTurnStart, targetIdAtTurnStart, deps } = ctx;

  const systemPrompt = buildSystemPrompt(cart, session, locale);
  const messages = [
    { role: 'system', content: systemPrompt },
    ...session.history,
    { role: 'user', content: message },
  ];
  const completion = await tutorClient.client.chat.completions.create(
    deps.buildCompletionOptions(tutorProvider, {
      model: tutorClient.model,
      messages,
      temperature: 0.4,
      max_tokens: 1500,
    }),
    deps.llmRequestOptions(tutorProvider),
  );
  const usage = deps.normalizeTokenUsage(completion.usage, {
    provider: tutorProvider,
    model: tutorClient.model,
    source: 'maestro_tutor_chat',
  });
  deps.recordProviderSuccess(tutorProvider);
  const rawReply = deps.cleanLLMResponse(completion.choices[0]?.message?.content || '');
  const { reply: parsedReply, judgments } = deps.parseConceptEval(rawReply);
  let reply = parsedReply;

  if (deps.isUnusableTutorReply(reply, {
    provider: tutorProvider,
    completionTokens: usage.completion_tokens,
    maxTokens: deps.localMaxTokens(),
  })) {
    const progressed = applyPreLlmAdvancement();
    const fallbackReply = deps.buildIdleAwareLocalFallback(
      cart, session, message, locale, targetIdAtTurnStart, progressed,
    );
    return finalizeReply(fallbackReply, 'local-fallback', {
      usage,
      coachedStepId: targetIdAtTurnStart,
    });
  }

  deps.advanceConcepts(session, message, locale);
  if (judgments && Object.keys(judgments).length > 0) {
    deps.advanceConceptsFromLLM(session, judgments, message, locale);
    deps.advanceConcepts(session, message, locale);
  }

  const postAdvanceFactorMismatch = findBlockedFactorProductMismatchMatch(cart, session, message, locale);
  if (postAdvanceFactorMismatch) {
    recordMisconceptionInsight(session, postAdvanceFactorMismatch);
    return finalizeReply(postAdvanceFactorMismatch.reply, 'misconception', {
      usage,
      coachedStepId: postAdvanceFactorMismatch.conceptId,
    });
  }

	  const postAdvanceMisconception = findBlockedMisconceptionMatch(cart, session, message, locale);
  if (postAdvanceMisconception) {
    recordMisconceptionInsight(session, postAdvanceMisconception);
    return finalizeReply(postAdvanceMisconception.reply, 'misconception', { usage });
  }

  const postAdvanceNumericMismatch = findBlockedNumericMismatchMatch(cart, session, message, locale);
  if (postAdvanceNumericMismatch) {
    recordMisconceptionInsight(session, postAdvanceNumericMismatch);
    return finalizeReply(postAdvanceNumericMismatch.reply, 'misconception', { usage });
  }

  const progressed = session.litCount > litAtTurnStart;
  const idleStreak = recordBlockedIdleTurn(session, targetIdAtTurnStart, progressed);
  const targetScaffold = targetIdAtTurnStart
    ? conceptRecoveryScaffold(cart.concepts?.[targetIdAtTurnStart], locale)
    : '';
  if (!progressed && targetScaffold && idleStreak >= 1) {
    reply = deps.buildLocalTutorReply(cart, session, message, locale, {
      progressed: false,
      scaffoldTier: scaffoldTierFromIdleStreak(idleStreak),
    });
    return finalizeReply(reply, 'local-fallback', { usage });
  }

  const [activeBlockedId] = deps.getNextBlockedConcept(cart, session);
  if (
    !progressed
    && activeBlockedId
    && targetIdAtTurnStart === activeBlockedId
    && tutorReplyLooksLikePraise(reply)
    && conceptRecoveryScaffold(cart.concepts?.[activeBlockedId], locale)
  ) {
    reply = deps.buildLocalTutorReply(cart, session, message, locale, {
      progressed: false,
      scaffoldTier: 1,
    });
    return finalizeReply(reply, 'local-fallback', { usage });
  }

  return finalizeReply(reply, tutorProvider, { usage });
}

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  const {
    cartridge_id,
    message,
    session_id = 'default',
    student_id = null,
    student_label = null,
  } = req.body;
  if (!cartridge_id || !message) {
    return res.status(400).json({ error: 'cartridge_id and message required' });
  }

  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;
  if (rejectProductionTutorUnavailable(req, res, locale)) return;

  const cart = getProductionCartridge(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });
  const session = getSession(session_id, cartridge_id);
  applySessionIdentity(session, {
    sessionId: session_id,
    cartridgeId: cartridge_id,
    studentId: student_id,
    studentLabel: student_label,
  });
  if (session.paused) {
    return res.status(423).json({
      error: 'Session paused by tutor',
      paused: true,
      concept_states: session.conceptStates,
      lit_count: session.litCount,
      total_concepts: session.totalConcepts,
      analytics: buildSessionAnalytics(session, cart, locale),
    });
  }
  const fellBack = cartridgeLocaleFellBack(cart, locale);
  const litAtTurnStart = session.litCount;
  const wasAllLitAtTurnStart = session.litCount === session.totalConcepts;
  const [targetIdAtTurnStart] = getNextBlockedConcept(cart, session);
  session._idleStuckCounted = false;
  const turnGraphDelta = [];

  return runChatTurn({
    req,
    res,
    cart,
    session,
    message,
    locale,
    sessionId: session_id,
    cartridgeId: cartridge_id,
    fellBack,
    litAtTurnStart,
    wasAllLitAtTurnStart,
    targetIdAtTurnStart,
    turnGraphDelta,
    flags: {
      useOrchestrator: USE_ORCHESTRATOR,
      useAffectRouting: USE_AFFECT_ROUTING,
    },
    deps: {
      getNextBlockedConcept,
      buildLocalTutorReply,
      enforcePreMasteryCompletionBoundary,
      redactPreMasteryLeakage,
      getTutorClient,
      recordSessionTurn,
      persistSessionInsightSnapshot,
      buildTutorMeta,
      buildSessionAnalytics,
      ensureOrchestratorFlags,
      sendStudentTurnResponse,
      bumpStuckCount,
      syncStuckCounters,
      buildQuitClose,
      buildDistressReply,
      buildDistressScaffoldReply,
      buildEpistemicRepairReply,
      buildMcPickRepair,
      recordEngagementInsight,
      isPromptInjection,
      buildIdleAwareLocalFallback,
      conceptRecoveryScaffold,
      getStuckCount,
      isTutorLLMAvailable,
      buildCompletionOptions,
      llmRequestOptions,
      normalizeTokenUsage,
      recordProviderSuccess,
      recordProviderFailure,
      stripConceptEval,
      cleanLLMResponse,
      isUnusableTutorReply,
      localMaxTokens,
      advanceConcepts,
      advanceConceptsFromLLM,
      parseConceptEval,
      runPostAdvanceInterceptors: runPostAdvanceInterceptorsForTurn,
      finalizeProportionReplies: finalizeProportionRepliesForTurn,
      runLegacyLlmTurn: runLegacyLlmTurnForChat,
    },
  });
});

// Start a new session (sends intro_hook)
app.post('/api/start', async (req, res) => {
  const {
    cartridge_id,
    session_id = 'default',
    student_id = null,
    student_label = null,
    resume = false,
  } = req.body;
  const cart = getProductionCartridge(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });

  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;
  if (rejectProductionTutorUnavailable(req, res, locale)) return;
  let fellBack = cartridgeLocaleFellBack(cart, locale);
  const r = (field) => {
    const out = pick(field, locale);
    if (out.fellBack) fellBack = true;
    return out.value;
  };
  const diagram = localizeDiagram(cart.diagram, locale);
  if (diagram.fellBack) fellBack = true;

  const resumeRequested = resume === true || resume === 'true';
  const key = sessionKey(session_id, cartridge_id);
  let session = null;
  let resumed = false;
  let resumedFromSnapshot = false;
  if (resumeRequested) {
    try {
      session = getExistingSession(session_id, cartridge_id);
      if (!session) {
        session = await resumeSessionFromSnapshot(session_id, cartridge_id);
        resumedFromSnapshot = Boolean(session);
      }
      resumed = Boolean(session);
    } catch (err) {
      console.error('Session resume failed:', err.message);
      return res.status(500).json({ error: 'Session resume failed' });
    }
  }

  if (!session) {
    sessions.delete(key);
    session = getSession(session_id, cartridge_id);
  }

  applySessionIdentity(session, {
    sessionId: session_id,
    cartridgeId: cartridge_id,
    studentId: student_id,
    studentLabel: student_label,
  });

  let intro;
  let usage = null;
  if (resumed) {
    intro = locale === 'fr'
      ? 'Session reprise. Continue à partir de l’idée active, puis écris ta prochaine étape.'
      : 'Session resumed. Keep going from the active idea, then write your next step.';
  } else {
    const tutorClient = getTutorClient(req);
    const useDeterministicOpening = STUDENT_OPENING_MODE === 'deterministic'
      || resolveTutorProfile(req) === 'production'
      || USE_ORCHESTRATOR;
    if (useDeterministicOpening) {
      intro = resolveSessionOpening(cart, locale, req);
    } else if (isTutorLLMAvailable(req)) {
      try {
        const [activeStepId] = getNextBlockedConcept(cart, session);
        const sysPrompt = buildTutorPrompt(cart, session, locale, activeStepId);
        const startInstruction = locale === 'fr'
          ? "[SYSTÈME] L'élève ouvre le problème. Écris 2–3 phrases chaleureuses et pose UNE question pour commencer l'étape active. Pas de formule complète, pas de choix de réponse."
          : '[SYSTEM] The student opened this problem. Write 2-3 warm sentences and ask ONE question for the active step. No full formula dump, no answer choices.';
        const completion = await tutorClient.client.chat.completions.create(buildCompletionOptions(tutorClient.provider, {
          model: tutorClient.model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: startInstruction },
          ],
          temperature: 0.5,
          max_tokens: 280,
        }), llmRequestOptions(tutorClient.provider));
        usage = normalizeTokenUsage(completion.usage, {
          provider: tutorClient.provider,
          model: tutorClient.model,
          source: 'maestro_tutor_start',
        });
        recordProviderSuccess(tutorClient.provider);
        intro = stripConceptEval(cleanLLMResponse(completion.choices[0]?.message?.content || '')) || resolveSessionOpening(cart, locale, req);
        if (isUnusableTutorReply(intro, {
          provider: tutorClient.provider,
          completionTokens: usage.completion_tokens,
          maxTokens: Math.min(280, localMaxTokens()),
        })) intro = resolveSessionOpening(cart, locale, req);
      } catch (err) {
        console.error(`${tutorClient.provider} intro error:`, err.message);
        recordProviderFailure(tutorClient.provider);
        intro = resolveSessionOpening(cart, locale, req);
        usage = null;
      }
    } else {
      intro = resolveSessionOpening(cart, locale, req);
    }
  }

  intro = redactPreMasteryLeakage(stripInternalTrackerLanguage(intro), cart, session, locale);
  if (!resumed) session.history.push({ role: 'assistant', content: intro });

  await persistSessionInsightSnapshot(
    session,
    cart,
    locale,
    session_id,
    cartridge_id,
    resumed ? 'session_resume' : 'session_start'
  );

  const tutorClient = getTutorClient(req);
  const [openingStepId] = getNextBlockedConcept(cart, session);
  const startPayload = {
    response: intro,
    progress_label: studentProgressLabel(cart, session, locale),
    active_step_id: openingStepId,
    kind: 'opening',
    input_affordances: defaultInputAffordances(locale, cart, session),
    concept_states: session.conceptStates,
    lit_count: session.litCount,
    total_concepts: session.totalConcepts,
    all_lit: session.litCount === session.totalConcepts,
    session_complete: session.litCount === session.totalConcepts,
    resumed,
    resumed_from_snapshot: resumedFromSnapshot,
    diagram: diagram.value,
    diagram_visible: cart.diagram_visible ?? true,
    concept_tag: r(cart.concept_tag),
    study_tip: r(cart.study_tip),
    formulas: r(cart.formulas) || null,
    problem_text: r(cart.problem_text),
    meta: buildTutorMeta(tutorClient, locale, fellBack),
    coherence: {
      pre_active_step_id: openingStepId,
      post_active_step_id: openingStepId,
      coached_step_id: openingStepId,
      progress_reply_aligned: true,
      reply_step_aligned: true,
    },
    analytics: buildSessionAnalytics(session, cart, locale),
    usage,
  };
  sendStudentTurnResponse(req, res, startPayload);
});

// Reset session
app.post('/api/reset/:id', (req, res) => {
  const sid = req.query.session_id || 'default';
  sessions.delete(sessionKey(sid, req.params.id));
  res.json({ ok: true });
});

// Tutor action plane: pause/resume a live session.
app.post('/api/tutor/session-control', requireTutorAuth, (req, res) => {
  const {
    session_id = 'default',
    cartridge_id,
    paused,
  } = req.body || {};
  if (!cartridge_id || typeof paused !== 'boolean') {
    return res.status(400).json({ error: 'cartridge_id and boolean paused are required' });
  }
  const cart = getProductionCartridge(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });
  const session = getSession(session_id, cartridge_id);
  session.paused = paused;
  res.json({
    ok: true,
    session_id,
    cartridge_id,
    paused: session.paused,
  });
});

// Tutor action plane: add private coaching context for the next tutor reply.
app.post('/api/tutor/note', requireTutorAuth, (req, res) => {
  const {
    session_id = 'default',
    cartridge_id,
    note = '',
  } = req.body || {};
  if (!cartridge_id) {
    return res.status(400).json({ error: 'cartridge_id is required' });
  }
  const cart = getProductionCartridge(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });
  const session = getSession(session_id, cartridge_id);
  const cleanNote = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  session.tutorNote = cleanNote || null;
  res.json({
    ok: true,
    session_id,
    cartridge_id,
    note_active: Boolean(session.tutorNote),
  });
});

// Session export — counters and concept states only (no transcript)
app.get('/api/session/export', requireTutorAuth, (req, res) => {
  const locale = resolveLocaleOrSend400(req, res);
  if (!locale) return;

  const session_id = String(req.query.session_id || '').trim();
  const cartridge_id = String(req.query.cartridge_id || '').trim();
  if (!session_id || !cartridge_id) {
    return res.status(400).json({ error: 'session_id and cartridge_id are required' });
  }

  const cart = getProductionCartridge(cartridge_id);
  if (!cart) return res.status(404).json({ error: 'Cartridge not found' });

  const session = getExistingSession(session_id, cartridge_id);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  return res.json(buildInsightSnapshot(session, cart, locale, {
    sessionId: session_id,
    cartridgeId: cartridge_id,
    source: 'session_export',
  }));
});

// Persisted session report — counter-only completed snapshot, no transcript.
app.get('/api/session/report', requireTutorAuth, async (req, res) => {
  const session_id = String(req.query.session_id || '').trim();
  const cartridge_id = String(req.query.cartridge_id || '').trim();
  if (!session_id || !cartridge_id) {
    return res.status(400).json({ error: 'session_id and cartridge_id are required' });
  }
  if (!SESSION_INSIGHTS_ENABLED) {
    return res.status(503).json({ error: 'Session insight persistence is disabled' });
  }

  try {
    const snapshot = await readInsightSnapshot(session_id, cartridge_id);
    return res.json(snapshot);
  } catch (err) {
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'Session report not found' });
    console.error('Session report read failed:', err.message);
    return res.status(500).json({ error: 'Session report read failed' });
  }
});

// Tutor history — completed snapshot summaries only, no transcript.
app.get('/api/tutor/sessions', requireTutorAuth, async (req, res) => {
  if (!SESSION_INSIGHTS_ENABLED) {
    return res.status(503).json({ error: 'Session insight persistence is disabled' });
  }
  const student_id = String(req.query.student_id || '').trim();
  const cartridge_id = String(req.query.cartridge_id || '').trim();
  const limit = Number(req.query.limit) || 50;

  try {
    const insightSessions = await listInsightSnapshots({
      studentId: student_id,
      cartridgeId: cartridge_id,
      limit,
    });
    return res.json({
      sessions: insightSessions,
      meta: {
        persistence: 'session insight snapshots',
        includes_transcripts: false,
      },
    });
  } catch (err) {
    console.error('Tutor session history read failed:', err.message);
    return res.status(500).json({ error: 'Tutor session history read failed' });
  }
});

// Phase D: roster and "needs push" signals from counter-only snapshots.
app.get('/api/tutor/roster', requireTutorAuth, async (req, res) => {
  if (!SESSION_INSIGHTS_ENABLED) {
    return res.status(503).json({ error: 'Session insight persistence is disabled' });
  }
  const student_id = String(req.query.student_id || '').trim();
  const limit = Number(req.query.limit) || 200;

  try {
    const snapshots = await loadInsightSnapshots({ studentId: student_id, limit });
    const students = aggregateRoster(snapshots);
    return res.json({
      students,
      meta: {
        needs_push_rule: 'incomplete AND mastery < 80 AND (current idle streak >= 2 OR max idle streak >= 3 OR idle status warn OR engagement trigger)',
        includes_transcripts: false,
      },
    });
  } catch (err) {
    console.error('Tutor roster read failed:', err.message);
    return res.status(500).json({ error: 'Tutor roster read failed' });
  }
});

// Phase E: topic rollup by cartridge concept_tag, exportable as JSON or CSV.
app.get('/api/tutor/topics', requireTutorAuth, async (req, res) => {
  if (!SESSION_INSIGHTS_ENABLED) {
    return res.status(503).json({ error: 'Session insight persistence is disabled' });
  }
  const student_id = String(req.query.student_id || '').trim();
  const format = String(req.query.format || 'json').toLowerCase();
  const limit = Number(req.query.limit) || 200;

  try {
    const snapshots = await loadInsightSnapshots({ studentId: student_id, limit });
    const topics = aggregateTopics(snapshots);
    if (format === 'csv') {
      const headers = [
        'concept_tag',
        'sessions',
        'completed_sessions',
        'completion_rate',
        'average_mastery_percent',
        'needs_push_sessions',
        'students',
        'last_seen_at',
      ];
      const rows = [
        headers.join(','),
        ...topics.map(topic => headers.map(header => csvEscape(topic[header])).join(',')),
      ];
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', 'attachment; filename="maestro-topic-rollup.csv"');
      return res.send(`${rows.join('\n')}\n`);
    }
    return res.json({
      topics,
      meta: {
        rollup: 'concept_tag',
        includes_transcripts: false,
      },
    });
  } catch (err) {
    console.error('Tutor topic rollup read failed:', err.message);
    return res.status(500).json({ error: 'Tutor topic rollup read failed' });
  }
});

// ── Boot ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

loadCartridges().then(async () => {
  const token = ensureTutorToken();
  if (!process.env.MAESTRO_TUTOR_TOKEN) {
    try {
      await persistTutorToken(token);
    } catch (err) {
      console.warn('Could not persist MAESTRO_TUTOR_TOKEN to .env:', err.message);
    }
  }
  app.listen(PORT, () => {
    console.log(`MAESTRO running on http://localhost:${PORT}`);
  });
});
