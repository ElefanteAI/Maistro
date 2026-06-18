#!/usr/bin/env node
// translate — fill missing fr translations by calling hermes-agent (or a direct provider).
//
// Usage:
//   node scripts/i18n/translate.js --cartridge s3q01
//   node scripts/i18n/translate.js --cartridge s3q01 --write
//   node scripts/i18n/translate.js --all --write
//   node scripts/i18n/translate.js --cartridge s3q01 --provider anthropic
//
// Flags:
//   --cartridge <id>      One cartridge by question_id prefix (e.g. s3q01)
//   --all                 Every cartridge that has missing fr fields
//   --write               Persist; otherwise dry-run prints proposed translations
//   --provider <name>     "hermes" (default) | "anthropic" | "xai" | "deepseek" | "openai" | "openrouter" | "stub"
//   --batch               Translate in provider batches where supported
//   --dry-stub            Use a stub translator (prepends "[FR] ") — fastest sanity check
//
// What it does:
//   - Reads each cartridge.
//   - Identifies fields where {en: "...", fr: null|""} or where evidence_keywords.fr is empty.
//   - Sends each missing leaf to the configured translator.
//   - Writes back into the cartridge with provenance: { source: "<provider>", reviewed: false }.
//   - NEVER overwrites a field whose provenance has reviewed:true.
//
// Hermes provider:
//   The script invokes `hermes chat -q '...' --skills bilingual-i18n -Q` and expects a
//   JSON object back with the translation. Hermes must be configured with an Anthropic
//   provider for best results.

import 'dotenv/config';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import OpenAI from 'openai';
import {
  iterateCartridgeFiles,
  readCartridge,
  writeCartridge,
  isTranslationPair,
  TRANSLATABLE_FIELDS,
  PER_LOCALE_ARRAYS,
  SUPPORTED_LOCALES,
  applyPath,
  readPath,
} from './lib.js';

const require = createRequire(import.meta.url);
const providerCatalog = require('../../data/providers/llm.json');
const providerDefs = Object.fromEntries(providerCatalog.providers.map(provider => [provider.id, provider]));
const cloudProviderIds = new Set(
  providerCatalog.providers
    .filter(provider => provider.kind === 'cloud')
    .map(provider => provider.id)
);
const openAiClients = new Map();
const DEEPSEEK_ALLOWED_MODEL = 'deepseek-v4-flash';
const FORBIDDEN_DEEPSEEK_MODEL_RE = /\b(pro|reasoner|reasoning|thinking|r1)\b/i;

function assertAllowedDeepSeekModel(provider, model) {
  if (provider !== 'deepseek') return;
  if (model !== DEEPSEEK_ALLOWED_MODEL || FORBIDDEN_DEEPSEEK_MODEL_RE.test(model)) {
    throw new Error(
      `Forbidden DeepSeek model "${model}". MAESTRO translation uses ${DEEPSEEK_ALLOWED_MODEL} only; never use DeepSeek Pro/thinking models.`
    );
  }
}

function cleanHermesOutput(stdout) {
  return stdout
    .split(/\r?\n/)
    .filter(line => !/^session_id:\s*/i.test(line.trim()))
    .join('\n')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function stripDiffPrefixes(text) {
  return text
    .split(/\r?\n/)
    .filter(line => !/^\s*-/.test(line))
    .filter(line => !/^\s*┊\s*review diff/.test(line))
    .filter(line => !/^\s*@@\s/.test(line))
    .filter(line => !/^[ab]\/\//.test(line))
    .map(line => line.replace(/^\+\s?/, ''))
    .join('\n');
}

function firstBalancedJsonObject(text) {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function cleanModelOutput(text) {
  return String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function normalizeBatchTranslations(raw, items) {
  const source = raw && typeof raw === 'object' && raw.text && typeof raw.text === 'object'
    ? raw.text
    : raw;
  const out = {};
  for (const item of items) {
    let value = source?.[item.key];
    if (value && typeof value === 'object' && !Array.isArray(value) && 'fr' in value) {
      value = value.fr;
    }
    out[item.key] = value;
  }
  return out;
}

function chunks(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function isMissingFr(pair) {
  if (!isTranslationPair(pair)) return false;
  if (pair.en == null || pair.en === '') return false;
  if (pair.fr == null || pair.fr === '') return true;
  return false;
}

function stubTranslate(en) {
  return `[FR] ${en}`;
}

function hermesTranslate(en, context = {}) {
  const prompt = JSON.stringify({
    task: 'translate',
    source_locale: 'en',
    target_locale: 'fr-CA',
    text: en,
    rules: [
      'Translate to Quebec French (fr-CA). Do not use France French.',
      'Preserve LaTeX exactly: $...$ and $$...$$ blocks must be byte-identical.',
      'Preserve variable names and identifiers verbatim.',
      'Use decimal commas (15,6) and guillemets « » where French typography requires.',
      'Match register: high-school student-facing, direct, encouraging, no slang.',
    ],
    context,
    output: 'Return ONLY the translated string, no quotes, no markdown fences, no commentary.',
  });
  const res = spawnSync('hermes', ['chat', '-q', prompt, '--skills', 'bilingual-i18n', '-Q'], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`hermes failed: ${res.stderr || res.stdout}`);
  }
  return cleanHermesOutput(res.stdout);
}

function hermesBatchTranslate(items, context = {}) {
  const prompt = JSON.stringify({
    task: 'translate_batch',
    source_locale: 'en',
    target_locale: 'fr-CA',
    rules: [
      'Translate to Quebec French (fr-CA). Do not use France French.',
      'Preserve LaTeX exactly: $...$ and $$...$$ blocks must be byte-identical.',
      'Preserve variable names and identifiers verbatim.',
      'Preserve answer option letters A, B, C, D and mathematical values.',
      'Use decimal commas (15,6) and guillemets « » where French typography requires.',
      'Match register: high-school student-facing, direct, encouraging, no slang.',
    ],
    context,
    items: items.map(item => ({
      key: item.key,
      kind: item.kind,
      text: item.text,
    })),
    output: 'Return ONLY a plain JSON object. Do not return a diff. Do not include + prefixes. Do not nest under text. Keys must exactly match item keys. String items map to one translated string. Array items map to an array of translated strings. No markdown fences, no commentary.',
  });
  const res = spawnSync('hermes', ['chat', '-q', prompt, '--skills', 'bilingual-i18n', '-Q'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    timeout: Number(process.env.HERMES_TRANSLATE_TIMEOUT_MS || 120000),
  });
  if (res.status !== 0) {
    const reason = res.error?.message || res.stderr || res.stdout || `exit status ${res.status}`;
    throw new Error(`hermes failed: ${reason}`);
  }
  const text = cleanHermesOutput(res.stdout);
  const balanced = firstBalancedJsonObject(text);
  if (!balanced) {
    throw new Error(`hermes batch did not return JSON: ${text.slice(0, 500)}`);
  }
  const jsonText = stripDiffPrefixes(balanced).replace(/,\s*}/g, '}');
  try {
    return normalizeBatchTranslations(JSON.parse(jsonText), items);
  } catch (e) {
    throw new Error(`hermes batch returned invalid JSON: ${e.message}\n${jsonText.slice(0, 1000)}`);
  }
}

function providerLabel(provider) {
  const def = providerDefs[provider];
  if (!def) return provider;
  const model = process.env[def.env?.model] || def.defaults?.model || provider;
  assertAllowedDeepSeekModel(provider, model);
  return `llm:${provider}:${model}`;
}

function providerHeaders(def) {
  const headers = {};
  for (const header of def.headers || []) {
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

function getOpenAiCompatibleProvider(provider) {
  const def = providerDefs[provider];
  if (!def || def.kind !== 'cloud') {
    throw new Error(`Provider ${provider} is not a configured cloud provider.`);
  }
  const model = process.env[def.env?.model] || def.defaults?.model;
  assertAllowedDeepSeekModel(provider, model);
  const apiKeyEnv = def.env?.api_key;
  const apiKey = process.env[apiKeyEnv] || '';
  if (!apiKey || apiKey.toLowerCase() === 'placeholder') {
    throw new Error(`${apiKeyEnv} is missing or placeholder.`);
  }
  const baseURL = process.env[def.env?.base_url] || def.defaults?.base_url;
  if (!openAiClients.has(provider)) {
    const options = { apiKey, baseURL };
    const defaultHeaders = providerHeaders(def);
    if (Object.keys(defaultHeaders).length > 0) options.defaultHeaders = defaultHeaders;
    openAiClients.set(provider, new OpenAI(options));
  }
  return { client: openAiClients.get(provider), model };
}

function buildTranslationPrompt(items, context = {}) {
  return {
    task: 'translate_batch',
    source_locale: 'en',
    target_locale: 'fr-CA',
    rules: [
      'Translate to Quebec French (fr-CA). Do not use France French.',
      'Preserve LaTeX exactly: $...$ and $$...$$ blocks must be byte-identical.',
      'Preserve Unicode math symbols, variables, coordinates, units, answer letters, and numeric values.',
      'Translate math vocabulary naturally for a Quebec secondary-school CST student.',
      'Use decimal commas in French prose, but do not alter code-like identifiers or equations.',
      'Keep evidence keyword arrays concise: translate each keyword or phrase; do not add new items.',
      'Return valid JSON only. No markdown fences. No commentary.',
    ],
    context,
    items: items.map(item => ({
      key: item.key,
      path: item.path || item.key,
      kind: item.kind,
      text: item.text,
    })),
    output: 'Return a plain JSON object. Keys must exactly match item keys. String items map to one translated string. Array items map to an array of translated strings of the same length.',
  };
}

async function openAiBatchTranslate(provider, items, context = {}) {
  const { client, model } = getOpenAiCompatibleProvider(provider);
  const def = providerDefs[provider];
  const modelItems = items.map((item, index) => ({
    ...item,
    key: `k${index}`,
    path: item.key,
  }));
  const inputSize = JSON.stringify(modelItems.map(item => item.text)).length;
  const maxTokens = Math.max(
    2000,
    Math.min(12000, Math.ceil(inputSize * Number(process.env.TRANSLATE_TOKEN_MULTIPLIER || 1.8)))
  );
  const payload = {
    model,
    messages: [
      {
        role: 'system',
        content: [
          'You are a meticulous fr-CA math education translator.',
          'You preserve mathematical notation and return only valid JSON.',
        ].join('\n'),
      },
      { role: 'user', content: JSON.stringify(buildTranslationPrompt(modelItems, context)) },
    ],
    temperature: 0.1,
    max_tokens: maxTokens,
  };
  if (def.request?.reasoning_effort_env && provider !== 'deepseek') {
    const reasoningEffort = process.env[def.request.reasoning_effort_env] || def.request.reasoning_effort_default || '';
    if (reasoningEffort !== 'off') payload.reasoning_effort = reasoningEffort;
  }
  if (provider === 'deepseek') {
    payload.thinking = { type: 'disabled' };
    delete payload.temperature;
  } else if (def.request?.thinking_env) {
    const thinkingType = process.env[def.request.thinking_env] || def.request.thinking_default || '';
    if (thinkingType !== 'off') payload.thinking = { type: thinkingType };
    if (payload.thinking?.type === 'enabled') delete payload.temperature;
  }
  const completion = await client.chat.completions.create(
    payload,
    { timeout: Number(process.env.TRANSLATE_TIMEOUT_MS || 60000) }
  );
  const text = cleanModelOutput(completion.choices?.[0]?.message?.content || '');
  const balanced = firstBalancedJsonObject(text);
  if (!balanced) {
    throw new Error(`${provider} batch did not return JSON: ${text.slice(0, 500)}`);
  }
  const jsonText = stripDiffPrefixes(balanced).replace(/,\s*}/g, '}');
  try {
    const normalized = normalizeBatchTranslations(JSON.parse(jsonText), modelItems);
    return Object.fromEntries(items.map((item, index) => [item.key, normalized[`k${index}`]]));
  } catch (e) {
    throw new Error(`${provider} batch returned invalid JSON: ${e.message}\n${jsonText.slice(0, 1000)}`);
  }
}

async function openAiTranslate(provider, en, context = {}) {
  const out = await openAiBatchTranslate(provider, [{ key: 'text', kind: 'string', text: en }], context);
  return out.text;
}

function anthropicTranslate(en, context = {}) {
  // Direct Anthropic call via env var ANTHROPIC_API_KEY. Uses fetch.
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set');
  const body = {
    model: process.env.ANTHROPIC_MODEL || 'claude-opus-4-7',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: [
          'Translate to Quebec French (fr-CA), not France French.',
          'Preserve LaTeX ($...$ and $$...$$) and variable names verbatim.',
          'Use decimal commas (15,6) and guillemets « » where French typography requires.',
          'Match register: high-school student-facing, direct, encouraging, no slang.',
          context.field ? `Context: ${context.field}` : '',
          'Return ONLY the translated string. No quotes. No commentary.',
          '',
          en,
        ].filter(Boolean).join('\n'),
      },
    ],
  };
  const synced = (async () => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(`anthropic ${res.status}: ${JSON.stringify(json)}`);
    return json.content?.[0]?.text?.trim() || '';
  })();
  return synced;
}

function pickTranslator(provider) {
  if (provider === 'stub') return (en) => stubTranslate(en);
  if (provider === 'hermes') return (en, ctx) => hermesTranslate(en, ctx);
  if (provider === 'anthropic') return (en, ctx) => anthropicTranslate(en, ctx);
  if (cloudProviderIds.has(provider)) return (en, ctx) => openAiTranslate(provider, en, ctx);
  throw new Error(`Unknown provider: ${provider}`);
}

async function batchTranslate(provider, items, context = {}) {
  if (provider === 'hermes') return hermesBatchTranslate(items, context);
  if (cloudProviderIds.has(provider)) return openAiBatchTranslate(provider, items, context);
  throw new Error(`--batch does not support --provider ${provider}`);
}

async function translateCartridge(cart, file, translator, opts) {
  const provenance = (cart.i18n?.translation_provenance || {});
  const isReviewed = (key) => provenance[key]?.reviewed === true;
  const setProvenance = (key, source) => {
    if (!cart.i18n) cart.i18n = { supported_locales: SUPPORTED_LOCALES.slice(), fr_complete: false, translation_provenance: {} };
    if (!cart.i18n.translation_provenance) cart.i18n.translation_provenance = {};
    cart.i18n.translation_provenance[key] = { source, reviewed: false };
  };

  const translateArray = async (key, node) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    if (!Array.isArray(node.en)) return false;
    if (Array.isArray(node.fr) && node.fr.length > 0) return false;
    if (isReviewed(key)) return false;
    node.fr = [];
    for (const item of node.en) {
      node.fr.push(await translator(item, { field: key }));
    }
    setProvenance(key, opts.providerLabel);
    count++;
    return true;
  };

  let count = 0;
  const visit = async (key, pair) => {
    if (!isMissingFr(pair)) return pair;
    if (isReviewed(key)) return pair;
    const fr = await translator(pair.en, { field: key });
    setProvenance(key, opts.providerLabel);
    count++;
    return { ...pair, fr };
  };

  // Translatable fields
  for (const path of TRANSLATABLE_FIELDS) {
    const leaves = readPath(cart, path);
    for (const { breadcrumb } of leaves) {
      // applyPath visits all leaves; we can't easily map per-leaf with async there,
      // so we use a simpler approach: re-read after each translator call.
    }
    // Simpler: walk and replace
    const replacements = [];
    applyPath(cart, path, (leaf) => leaf); // no-op walk to ensure paths exist; actual mutation below
    const found = readPath(cart, path);
    for (const { value, breadcrumb } of found) {
      if (isMissingFr(value)) {
        const key = breadcrumb.replace(/^\./, '');
        const fr = await translator(value.en, { field: key });
        replacements.push({ key, breadcrumb, fr });
      }
    }
    for (const r of replacements) {
      // Walk again and update the leaf whose breadcrumb matches.
      let i = 0;
      applyPath(cart, path, (leaf) => {
        if (isMissingFr(leaf) && i++ === replacements.findIndex(x => x.breadcrumb === r.breadcrumb && x.key === r.key)) {
          setProvenance(r.key, opts.providerLabel);
          count++;
          return { ...leaf, fr: r.fr };
        }
        return leaf;
      });
    }
  }

  // concept descriptions / formula_explanations / auto_celebrate
  if (cart.concepts && typeof cart.concepts === 'object') {
    for (const [id, c] of Object.entries(cart.concepts)) {
      if (!c || typeof c !== 'object') continue;
      await translateArray(`concepts.${id}.evidence_keywords`, c.evidence_keywords);
      for (const fieldName of ['description', 'formula_explanation', 'auto_celebrate']) {
        const v = c[fieldName];
        const key = `concepts.${id}.${fieldName}`;
        if (isMissingFr(v) && !isReviewed(key)) {
          const fr = await translator(v.en, { field: key });
          c[fieldName] = { ...v, fr };
          setProvenance(key, opts.providerLabel);
          count++;
        }
      }
      // misconceptions value translation
      if (c.misconceptions && typeof c.misconceptions === 'object' && !Array.isArray(c.misconceptions)) {
        for (const [k, v] of Object.entries(c.misconceptions)) {
          const key = `concepts.${id}.misconceptions.${k}`;
          if (isMissingFr(v) && !isReviewed(key)) {
            const fr = await translator(v.en, { field: key });
            c.misconceptions[k] = { ...v, fr };
            setProvenance(key, opts.providerLabel);
            count++;
          }
        }
      }
    }
  }

  for (const path of PER_LOCALE_ARRAYS) {
    const leaves = readPath(cart, path);
    for (const { value, breadcrumb } of leaves) {
      await translateArray(breadcrumb.replace(/^\./, ''), value);
    }
  }

  return count;
}

async function translateCartridgeBatch(cart, file, opts) {
  const provenance = (cart.i18n?.translation_provenance || {});
  const isReviewed = (key) => provenance[key]?.reviewed === true;
  const setProvenance = (key, source) => {
    if (!cart.i18n) cart.i18n = { supported_locales: SUPPORTED_LOCALES.slice(), fr_complete: false, translation_provenance: {} };
    if (!cart.i18n.translation_provenance) cart.i18n.translation_provenance = {};
    cart.i18n.translation_provenance[key] = { source, reviewed: false };
  };
  const missingArray = (node) =>
    node && typeof node === 'object' && !Array.isArray(node) &&
    Array.isArray(node.en) &&
    (!Array.isArray(node.fr) || node.fr.length === 0);

  const items = [];
  const addPair = (key, pair) => {
    if (isMissingFr(pair) && !isReviewed(key)) {
      items.push({ key, kind: 'string', text: pair.en, ref: pair });
    }
  };
  const addArray = (key, node) => {
    if (missingArray(node) && !isReviewed(key)) {
      items.push({ key, kind: 'array', text: node.en, ref: node });
    }
  };

  for (const path of TRANSLATABLE_FIELDS) {
    for (const { value, breadcrumb } of readPath(cart, path)) {
      addPair(breadcrumb.replace(/^\./, ''), value);
    }
  }

  if (cart.concepts && typeof cart.concepts === 'object') {
    for (const [id, c] of Object.entries(cart.concepts)) {
      if (!c || typeof c !== 'object') continue;
      addArray(`concepts.${id}.evidence_keywords`, c.evidence_keywords);
      for (const fieldName of ['description', 'formula_explanation', 'auto_celebrate']) {
        addPair(`concepts.${id}.${fieldName}`, c[fieldName]);
      }
      if (c.misconceptions && typeof c.misconceptions === 'object' && !Array.isArray(c.misconceptions)) {
        for (const [k, v] of Object.entries(c.misconceptions)) {
          addPair(`concepts.${id}.misconceptions.${k}`, v);
        }
      }
    }
  }

  for (const path of PER_LOCALE_ARRAYS) {
    for (const { value, breadcrumb } of readPath(cart, path)) {
      addArray(breadcrumb.replace(/^\./, ''), value);
    }
  }

  if (items.length === 0) return 0;

  const chunkSize = Math.max(1, Number(process.env.TRANSLATE_BATCH_SIZE || process.env.HERMES_TRANSLATE_BATCH_SIZE || 12));
  const translations = {};
  for (const chunk of chunks(items, chunkSize)) {
    Object.assign(translations, await batchTranslate(opts.provider, chunk, { file: file.name }));
  }
  let count = 0;
  for (const item of items) {
    const translated = translations[item.key];
    if (item.kind === 'array') {
      if (!Array.isArray(translated) || translated.length < item.text.length) {
        throw new Error(
          `Invalid array translation for ${item.key}: expected at least ${item.text.length}, got ${
            Array.isArray(translated) ? translated.length : typeof translated
          } (${JSON.stringify(translated).slice(0, 300)})`
        );
      }
      item.ref.fr = translated.slice(0, item.text.length);
    } else {
      if (typeof translated !== 'string' || translated.trim() === '') {
        const sample = JSON.stringify(translated);
        throw new Error(`Invalid string translation for ${item.key}: ${String(sample).slice(0, 300)}`);
      }
      item.ref.fr = translated;
    }
    setProvenance(item.key, opts.providerLabel);
    count++;
  }
  return count;
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const all = args.includes('--all');
  const batch = args.includes('--batch');
  const cIdx = args.indexOf('--cartridge');
  const onlyId = cIdx >= 0 ? args[cIdx + 1] : null;
  const pIdx = args.indexOf('--provider');
  const provider = pIdx >= 0 ? args[pIdx + 1] : (args.includes('--dry-stub') ? 'stub' : 'hermes');
  const translator = pickTranslator(provider);
  const label = provider === 'stub'
    ? 'stub'
    : (provider === 'anthropic' ? `llm:${process.env.ANTHROPIC_MODEL || 'claude-opus-4-7'}` : providerLabel(provider));

  if (!all && !onlyId) {
    console.error('Usage: translate.js (--cartridge <id> | --all) [--write] [--provider hermes|anthropic|xai|deepseek|openai|openrouter|stub]');
    process.exit(2);
  }

  let totalChanged = 0;
  for await (const file of iterateCartridgeFiles()) {
    if (onlyId && !file.name.startsWith(onlyId)) continue;
    const cart = await readCartridge(file.path);
    const before = JSON.stringify(cart);
    const n = batch
      ? await translateCartridgeBatch(cart, file, { provider, providerLabel: label })
      : await translateCartridge(cart, file, translator, { providerLabel: label });
    if (n === 0) continue;
    if (write) await writeCartridge(file.path, cart);
    const after = JSON.stringify(cart);
    if (after !== before) totalChanged++;
    console.log(`${write ? 'WROTE' : 'WOULD WRITE'}: ${file.path} (${n} fields)`);
  }
  console.log(`\n${totalChanged} cartridge(s) ${write ? 'updated' : 'would be updated'}.`);
}

main().catch(e => { console.error(e.message); process.exit(2); });
