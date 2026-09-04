#!/usr/bin/env node
// Verify public/index.html does not hardcode visible UI copy.
// UI language should come from data/i18n/ui/{en,fr}.json at runtime.

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const [html, enCatalogRaw, frCatalogRaw] = await Promise.all([
  readFile(join(root, 'public', 'index.html'), 'utf8'),
  readFile(join(root, 'data', 'i18n', 'ui', 'en.json'), 'utf8'),
  readFile(join(root, 'data', 'i18n', 'ui', 'fr.json'), 'utf8'),
]);

const catalogs = {
  en: JSON.parse(enCatalogRaw),
  fr: JSON.parse(frCatalogRaw),
};

const issues = [];

function catalogLeaves(node, path = '', leaves = new Map()) {
  if (Array.isArray(node)) {
    if (node.length === 0) leaves.set(path, { type: 'array', value: node });
    node.forEach((value, index) => catalogLeaves(value, `${path}[${index}]`, leaves));
    return leaves;
  }
  if (node !== null && typeof node === 'object') {
    const entries = Object.entries(node);
    if (entries.length === 0) leaves.set(path, { type: 'object', value: node });
    for (const [key, value] of entries) {
      catalogLeaves(value, path ? `${path}.${key}` : key, leaves);
    }
    return leaves;
  }
  leaves.set(path, { type: node === null ? 'null' : typeof node, value: node });
  return leaves;
}

const catalogLeafMaps = {
  en: catalogLeaves(catalogs.en),
  fr: catalogLeaves(catalogs.fr),
};
const allCatalogPaths = new Set([
  ...catalogLeafMaps.en.keys(),
  ...catalogLeafMaps.fr.keys(),
]);

for (const path of [...allCatalogPaths].sort()) {
  const enLeaf = catalogLeafMaps.en.get(path);
  const frLeaf = catalogLeafMaps.fr.get(path);
  if (!enLeaf) {
    issues.push(`UI catalog key exists only in fr: ${path}`);
    continue;
  }
  if (!frLeaf) {
    issues.push(`UI catalog key exists only in en: ${path}`);
    continue;
  }
  if (enLeaf.type !== frLeaf.type) {
    issues.push(`UI catalog type mismatch at ${path}: en=${enLeaf.type}, fr=${frLeaf.type}`);
    continue;
  }
  if (enLeaf.type === 'string') {
    if (!enLeaf.value.trim()) issues.push(`empty English UI copy: ${path}`);
    if (!frLeaf.value.trim()) issues.push(`empty French UI copy: ${path}`);
  }
}

if (!/<html\s+lang="en">/i.test(html)) {
  issues.push('initial document language must be English');
}
if (!/<button class="locale-toggle-option active" data-locale="en">EN<\/button>/.test(html)) {
  issues.push('initial locale toggle must select English');
}
if (/<button class="locale-toggle-option active" data-locale="fr">FR<\/button>/.test(html)) {
  issues.push('French locale toggle must not be initially active');
}
if (!/return 'en';\s*\}\)\(\),\s*catalog:/m.test(html)) {
  issues.push('browser locale state must default to English when the user has no saved choice');
}
if (!/headers\.set\('X-Maestro-Tutor-Profile', isLocalStudentHost \? 'local' : 'production'\)/.test(html)) {
  issues.push('student UI must route localhost tutoring to the local Ollama profile');
}

const body = html
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<style[\s\S]*?<\/style>/gi, '');

const allowedText = new Set(['EN', 'FR', 'MAESTRO']);
const letterPattern = /[A-Za-zÀ-ÖØ-öø-ÿ]/;

for (const match of body.matchAll(/>([^<>]+)</g)) {
  const text = match[1].replace(/\s+/g, ' ').trim();
  if (!text || !letterPattern.test(text)) continue;
  if (allowedText.has(text)) continue;
  issues.push(`visible text: ${JSON.stringify(text)}`);
}

for (const match of body.matchAll(/\s(placeholder|title|aria-label|alt)="([^"]*)"/g)) {
  const [, attr, value] = match;
  const text = value.trim();
  if (!text || !letterPattern.test(text)) continue;
  if (attr === 'placeholder' && /^xai-/i.test(text)) continue;
  issues.push(`${attr}: ${JSON.stringify(text)}`);
}

if (issues.length) {
  console.error(`UI i18n audit failed: ${issues.length} issue(s).`);
  for (const issue of issues) console.error(`  - ${issue}`);
  process.exit(1);
}

console.log(`UI i18n audit passed (${catalogLeafMaps.en.size} paired catalog leaves; no hardcoded visible copy).`);
