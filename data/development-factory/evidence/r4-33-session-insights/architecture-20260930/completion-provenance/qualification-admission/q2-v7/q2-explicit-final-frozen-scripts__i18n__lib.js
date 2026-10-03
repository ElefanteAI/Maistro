// Shared helpers for i18n scripts. Implements the bilingual-i18n skill conventions.

import { readFile, writeFile, readdir } from 'fs/promises';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { rectangleModelError } from '../../lib/rectangle-math-workspace.js';
import { authoredTeachingDeliveryError } from '../../lib/authored-teaching-selection.js';
import { validateClarificationMetadata, problemContractV7Error } from '../../lib/cartridge-compiler.js';
import { solutionPathBindingsContractError } from '../../lib/solution-completion.js';

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = join(here, '..', '..');
export const CARTRIDGES_ROOT = join(REPO_ROOT, 'data', 'cartridges');

export const SUPPORTED_LOCALES = ['en', 'fr'];

// mathematical_model carries only capability IDs, symbols, numeric coefficients
// and concept references. Its generated teaching text is localized by the
// workspace; the compiler rejects arbitrary prose/unknown fields in this object.
export const NON_TRANSLATABLE_CONTRACTS = [
  {field:'mathematical_model',validate:rectangleModelError},
  {field:'teaching_delivery',validate:cart => authoredTeachingDeliveryError(cart.teaching_delivery)},
  {field:'solution_path_bindings',validate:solutionPathBindingsContractError},
  {field:'clarification_metadata', validate:cart => {
    try { validateClarificationMetadata(cart); return null; } catch (error) { return error.message; }
  }},
  {field:'problem_contract', validate:cart => cart.problem_contract === undefined ? null : problemContractV7Error(cart.problem_contract)},
];

// Field paths in a cartridge whose leaves are user-facing strings that must be translated.
// Each entry is a function (cart) => list of { path, get(), set(value) } accessors.
// Some are direct fields, some are nested paths with arrays.
export const TRANSLATABLE_FIELDS = [
  'question_title',
  'problem_text',
  'strategy_overview',
  'study_tip',
  'concept_tag',
  'formulas',
  'final_answer_explanation',
  'problem_contract.identity_source.material_boundary',
  'problem_contract.mathematical_problem.displayed_problem',
  'problem_contract.mathematical_problem.choices[].display',
  'problem_contract.learning_objectives.items[].text',
  'problem_contract.transformations.items[].before',
  'problem_contract.transformations.items[].after',
  'problem_contract.transformations.items[].justification',
  'problem_contract.transformations.items[].help',
  'problem_contract.learner_questions.items[].question',
  'problem_contract.learner_questions.items[].context',
  'problem_contract.learner_questions.items[].source_fact',
  'problem_contract.learner_questions.items[].student_help',
  'problem_contract.assessment.correct_solution',
  'problem_contract.assessment.reasoning',
  'problem_contract.assessment.help',
  'problem_contract.assessment.open_concerns',
  'problem_contract.assessment.route_label',
  // arrays of strings:
  'solution_path[]',
  'final_reflection[]',
  // nested:
  'conversation_anchors.intro_hook',
  'conversation_anchors.novice_scaffold.opening',
  'conversation_anchors.novice_scaffold.first_question',
  'conversation_anchors.novice_scaffold.options',
  'conversation_anchors.engagement_response.empathy',
  'conversation_anchors.engagement_response.why_it_matters',
  'conversation_anchors.engagement_response.choices[]',
  // dynamic dict:
  'conversation_anchors.clarification_responses.{*}',
  'conversation_anchors.clarification_responses.{*}.variants[]',
  // diagrams description:
  'diagram.description',
];

// Per-locale array fields (split arrays, not {en,fr} pair).
export const PER_LOCALE_ARRAYS = [
  'guardrails.leakage_patterns',
  'guardrails.validation_patterns',
];

// Per-concept fields:
//   concepts.{*}.description (string -> {en,fr})
//   concepts.{*}.evidence_keywords (array -> { en: [...], fr: [...] })
//   concepts.{*}.misconceptions (object {wrong_text: fix_text} -> object {wrong: {en,fr}: {en,fr}})
//     For simplicity we keep keys English-keyed (they're identifiers used by the prompt) and
//     translate values only.
//   concepts.{*}.formula_explanation (string -> {en,fr})
//   concepts.{*}.auto_celebrate (string -> {en,fr})
export const CONCEPT_FIELDS = {
  description: 'string',
  formula_explanation: 'string',
  auto_celebrate: 'string',
  evidence_keywords: 'array',
  misconceptions: 'dict-string-values',
};

export async function* iterateCartridgeFiles() {
  const sections = await readdir(CARTRIDGES_ROOT);
  for (const sec of sections) {
    if (!sec.startsWith('sec')) continue;
    const dir = join(CARTRIDGES_ROOT, sec);
    const files = await readdir(dir);
    for (const f of files) {
      if (f.endsWith('.json')) yield { path: join(dir, f), section: sec, name: basename(f, '.json') };
    }
  }
}

export async function readCartridge(path) {
  const raw = await readFile(path, 'utf8');
  return JSON.parse(raw);
}

export async function writeCartridge(path, cart) {
  await writeFile(path, JSON.stringify(cart, null, 2) + '\n');
}

// True if `node` is a translation pair (object whose only keys are locale codes).
export function isTranslationPair(node) {
  if (node == null || typeof node !== 'object' || Array.isArray(node)) return false;
  const keys = Object.keys(node);
  if (keys.length === 0) return false;
  return keys.every(k => SUPPORTED_LOCALES.includes(k));
}

// Convert a bare string to the {en,fr} pair shape, leaving fr null for translator.
export function toPair(str) {
  return { en: str, fr: null };
}

// Walk an object using a dotted path, applying `transform` to the leaf.
// Path syntax:
//   "a.b.c"     -> a.b.c
//   "a.b[]"     -> each element of array a.b
//   "a.{*}.b"   -> for each key of a, then .b
export function applyPath(obj, path, transform) {
  const parts = path.split('.');
  function step(node, idx) {
    if (node == null) return;
    const seg = parts[idx];
    if (seg == null) {
      // shouldn't reach
      return;
    }
    if (seg.endsWith('[]')) {
      const key = seg.slice(0, -2);
      const arr = key ? node[key] : node;
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        if (idx === parts.length - 1) {
          arr[i] = transform(arr[i]);
        } else {
          step(arr[i], idx + 1);
        }
      }
      return;
    }
    if (seg === '{*}') {
      if (typeof node !== 'object') return;
      for (const k of Object.keys(node)) {
        if (idx === parts.length - 1) {
          node[k] = transform(node[k]);
        } else {
          step(node[k], idx + 1);
        }
      }
      return;
    }
    if (idx === parts.length - 1) {
      if (seg in node) node[seg] = transform(node[seg]);
      return;
    }
    if (seg in node) step(node[seg], idx + 1);
  }
  step(obj, 0);
}

// Walk and read leaves matching a translatable path.
export function readPath(obj, path) {
  const parts = path.split('.');
  const out = [];
  function step(node, idx, breadcrumb) {
    if (node == null) return;
    const seg = parts[idx];
    if (seg == null) return;
    if (seg.endsWith('[]')) {
      const key = seg.slice(0, -2);
      const arr = key ? node[key] : node;
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        if (idx === parts.length - 1) out.push({ value: arr[i], breadcrumb: `${breadcrumb}${key ? '.' + key : ''}[${i}]` });
        else step(arr[i], idx + 1, `${breadcrumb}${key ? '.' + key : ''}[${i}]`);
      }
      return;
    }
    if (seg === '{*}') {
      if (typeof node !== 'object') return;
      for (const k of Object.keys(node)) {
        if (idx === parts.length - 1) out.push({ value: node[k], breadcrumb: `${breadcrumb}.${k}` });
        else step(node[k], idx + 1, `${breadcrumb}.${k}`);
      }
      return;
    }
    if (idx === parts.length - 1) {
      if (seg in node) out.push({ value: node[seg], breadcrumb: `${breadcrumb}.${seg}` });
      return;
    }
    if (seg in node) step(node[seg], idx + 1, `${breadcrumb}.${seg}`);
  }
  step(obj, 0, '');
  return out;
}
