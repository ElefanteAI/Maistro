#!/usr/bin/env node

import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const failures = [];

function repoPath(absolutePath) {
  return relative(root, absolutePath).split('\\').join('/');
}

function fail(message) {
  failures.push(message);
}

function read(relativePath) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    fail(`Missing required file: ${relativePath}`);
    return '';
  }
  return readFileSync(absolutePath, 'utf8');
}

function collectMarkdown(entry, { excludeEvidence = false } = {}) {
  const absolutePath = join(root, entry);
  if (!existsSync(absolutePath)) return [];
  if (!statSync(absolutePath).isDirectory()) return absolutePath.endsWith('.md') ? [absolutePath] : [];

  const files = [];
  for (const name of readdirSync(absolutePath)) {
    const child = join(absolutePath, name);
    const childPath = repoPath(child);
    if (
      excludeEvidence
      && (childPath === 'docs/archive' || childPath.startsWith('docs/archive/')
        || childPath === 'docs/generated' || childPath.startsWith('docs/generated/'))
    ) {
      continue;
    }
    files.push(...collectMarkdown(childPath, { excludeEvidence }));
  }
  return files;
}

function requireText(relativePath, snippets) {
  const text = read(relativePath);
  for (const snippet of snippets) {
    if (!text.includes(snippet)) fail(`${relativePath} is missing required policy text: ${snippet}`);
  }
}

function validateLocalLinks(files) {
  const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
  for (const absolutePath of files) {
    const text = readFileSync(absolutePath, 'utf8');
    let match;
    while ((match = linkPattern.exec(text))) {
      const rawTarget = match[1].trim();
      if (!rawTarget || rawTarget.startsWith('#') || /^(?:https?:|mailto:)/i.test(rawTarget)) continue;
      const target = decodeURIComponent(rawTarget.split('#')[0].split('?')[0]);
      if (!target) continue;
      const resolvedTarget = resolve(dirname(absolutePath), target);
      if (!existsSync(resolvedTarget)) {
        fail(`${repoPath(absolutePath)} has broken local link: ${rawTarget}`);
      }
    }
  }
}

const requiredFiles = [
  'AGENTS.md',
  'docs/README.md',
  'docs/development/current-work.md',
  'docs/technical/architecture.md',
  'docs/technical/llm-primary-delivery.md',
  'docs/debug/delivery-failure-classes.md',
  'docs/archive/README.md',
  'docs/generated/README.md',
  'docs/generated/sec4-test-run-log.md',
  'docs/generated/sec4-english-open-questions-registry.md',
];
for (const file of requiredFiles) read(file);

requireText('AGENTS.md', [
  '# MAESTRO — Mandatory Agent Entry Point',
  'docs/README.md',
  'docs/development/current-work.md',
  'Never use `docs/archive/` or `docs/generated/` as current truth',
]);
requireText('docs/README.md', [
  '## Product lane',
  '## Development lane',
  'development/current-work.md',
  'Explicit user approval',
]);
requireText('docs/development/current-work.md', [
  '**Type:** Mutable current-state snapshot',
  '**Authority:** Sole documentation authority for active engineering priorities and resume context',
  '## Stop conditions',
]);
requireText('docs/archive/README.md', [
  '**Type:** Frozen historical evidence',
  'Agents must not load this folder by default',
]);
requireText('docs/generated/README.md', [
  '**Type:** Machine-generated evidence',
  'Agents must not load it by default',
]);
requireText('docs/technical/architecture.md', [
  '**Authority:** Canonical overview of shipped product architecture',
  'classify → evaluate → apply → target → route → validate → emit',
]);
requireText('docs/debug/delivery-failure-classes.md', [
  '**Not authority for:** Active status, release readiness, or next simulator work',
  '## Correction Protocol',
]);
requireText('docs/generated/sec4-test-run-log.md', [
  '**Authority:** None for active priorities, diagnosis, or release status',
]);
requireText('docs/generated/sec4-english-open-questions-registry.md', [
  '**Authority:** None for active priorities, next actions, or release claims',
]);

const activeFiles = [
  ...collectMarkdown('AGENTS.md'),
  ...collectMarkdown('README.md'),
  ...collectMarkdown('.github/skills/maestro-v6/SKILL.md'),
  ...collectMarkdown('docs', { excludeEvidence: true }),
];
const uniqueActiveFiles = [...new Set(activeFiles)];
validateLocalLinks([
  ...uniqueActiveFiles,
  join(root, 'docs/archive/README.md'),
  join(root, 'docs/generated/README.md'),
]);

const duplicateStatusPattern = /^#{1,3}\s+.*Current (?:project )?Status\b|Current Status - Read First/im;
const forbiddenActiveReferences = [
  'docs/debug/sec4-test-run-log.md',
  'docs/debug/sec4-english-open-questions-registry.md',
  'docs/debug/sec4-english-simulator-baseline-2026-06-10.md',
  'sec4-s4q18-handoff-2026-07-10.md',
  'sec4-s4q18-continuation-protocol-2026-07-10.md',
];
let activeStatusAuthorityCount = 0;
for (const absolutePath of uniqueActiveFiles) {
  const path = repoPath(absolutePath);
  const text = readFileSync(absolutePath, 'utf8');
  if (path !== 'docs/development/current-work.md' && duplicateStatusPattern.test(text)) {
    fail(`${path} duplicates active status outside docs/development/current-work.md`);
  }
  if (text.includes('Sole documentation authority for active engineering priorities')) {
    activeStatusAuthorityCount += 1;
  }
  for (const forbiddenReference of forbiddenActiveReferences) {
    if (text.includes(forbiddenReference)) {
      fail(`${path} references retired active path: ${forbiddenReference}`);
    }
  }
}
if (activeStatusAuthorityCount !== 1) {
  fail(`Expected exactly one active-status authority declaration; found ${activeStatusAuthorityCount}`);
}

const forbiddenActiveFiles = [
  'docs/debug/sec4-test-run-log.md',
  'docs/debug/sec4-english-open-questions-registry.md',
  'docs/debug/sec4-english-simulator-baseline-2026-06-10.md',
  'docs/debug/sec4-s4q18-handoff-2026-07-10.md',
  'docs/agent/sec4-s4q18-continuation-protocol-2026-07-10.md',
];
for (const file of forbiddenActiveFiles) {
  if (existsSync(join(root, file))) fail(`Retired file returned to active documentation: ${file}`);
}

const developmentDocs = collectMarkdown('docs/development').map(repoPath).sort();
if (developmentDocs.join(',') !== 'docs/development/current-work.md') {
  fail(`docs/development must contain only current-work.md; found: ${developmentDocs.join(', ')}`);
}

const openRegistrySource = read('scripts/simulator/sec4_open_registry.js');
const runLogSource = read('scripts/simulator/document_test_runs.js');
for (const [file, source] of [
  ['scripts/simulator/sec4_open_registry.js', openRegistrySource],
  ['scripts/simulator/document_test_runs.js', runLogSource],
]) {
  if (!source.includes("'docs', 'generated'")) fail(`${file} must write under docs/generated/`);
  if (source.includes("'docs', 'debug'")) fail(`${file} still writes generated evidence under docs/debug/`);
}

const architecture = read('docs/technical/architecture.md');
if (/staleness notice/i.test(architecture)) fail('docs/technical/architecture.md cannot disclaim its canonical product authority');
const llmDelivery = read('docs/technical/llm-primary-delivery.md');
if (/\*\*Subordinate to:\*\*/i.test(llmDelivery)) fail('A shipped technical contract cannot be subordinate to planning');

if (failures.length) {
  console.error(`DOCUMENTATION POLICY: RED (${failures.length} issue${failures.length === 1 ? '' : 's'})`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`DOCUMENTATION POLICY: GREEN (${uniqueActiveFiles.length} active Markdown files checked)`);
