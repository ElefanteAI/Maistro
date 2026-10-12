#!/usr/bin/env node

import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';


import { runtimeContractSha256 } from '../lib/runtime-contract-hash.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const failures = [];

function thinPromptIssues(text) {
  const issues = [];
  if (!text.includes('docs/user/installation.md')) issues.push('missing canonical installation route');
  if (!text.includes('docs/development/current-work.md')) issues.push('missing current-state route');
  if (/^##\s+STEP\s+\d/im.test(text) || /winget install|\$env:MAESTRO_\w+\s*=/i.test(text)) issues.push('duplicates installation procedure or configuration');
  return issues;
}

function previewGuideIssues(text) {
  return /This runs source changes with|New in this preview:|^## Current Partner Candidate/im.test(text)
    ? ['contains mutable preview state instead of routing to current-work'] : [];
}

function currentStateIssues(text) {
  const issues = [];
  if (text.trimEnd().split(/\r?\n/).length > 200) issues.push('exceeds 200-line current-state boundary; preserve history in the archive');
  if (/^#{2,3}\s+(?:Historical checkpoint|Historical decision|Superseded|Prior package evidence|Legacy Stage|Preserved baseline investigations)\b/im.test(text)) issues.push('contains historical/superseded execution blocks');
  return issues;
}
function durableMemoryIssues(text) {
  const issues = [];
  for (const section of ['Delivery contract', 'Release milestone map', 'Resume checkpoint']) {
    if (!text.includes('## ' + section + '\n')) issues.push('missing durable memory section: ' + section);
  }
  const contract = text.split('## Delivery contract\n')[1]?.split('\n## ')[0] || '';
  for (const label of ['Goal ID', 'Done when', 'Non-goals']) {
    if (!new RegExp('\\*\\*' + label + ':\\*\\*[^\\S\\r\\n]*\\S').test(contract)) issues.push('missing delivery field: ' + label);
  }
  const checkpoint = text.split('## Resume checkpoint\n')[1]?.split('\n## ')[0] || '';
  for (const label of ['Task', 'Baseline', 'Evidence', 'Decisions', 'Blockers', 'Resources', 'Next action', 'Invalidation']) {
    if (!new RegExp('^- \\*\\*' + label + ':\\*\\*[^\\S\\r\\n]*\\S', 'm').test(checkpoint)) issues.push('missing resume field: ' + label);
  }
  return issues;
}
if (process.argv.includes('--self-test')) {
  const memory = '## Delivery contract\n**Goal ID:** goal\n**Done when:** verified\n**Non-goals:** other scope\n## Release milestone map\nR0\n## Resume checkpoint\n' + ['Task', 'Baseline', 'Evidence', 'Decisions', 'Blockers', 'Resources', 'Next action', 'Invalidation'].map(label => '- **' + label + ':** recorded').join('\n');
  assert.deepEqual(durableMemoryIssues(memory), []);
  assert.ok(durableMemoryIssues(memory.replace('**Goal ID:** goal', '**Goal ID:**')).length);
  assert.ok(durableMemoryIssues(memory.replace('- **Next action:** recorded', '- **Next action:**')).length);
  assert.ok(durableMemoryIssues(memory.replace('## Resume checkpoint', '## Historical note')).length);
  assert.ok(durableMemoryIssues(memory.replace('- **Evidence:** recorded', '')).length);
  const route = 'docs/user/installation.md docs/development/current-work.md';
  assert.deepEqual(thinPromptIssues(route), []);
  assert.ok(thinPromptIssues('standalone instructions').length);
  assert.ok(thinPromptIssues(route + '\n## STEP 1 — Install Git\nwinget install Git.Git').length);
  assert.ok(thinPromptIssues(route + '\n$env:MAESTRO_PROVIDER = "xai"').length);
  assert.deepEqual(previewGuideIssues('Ask the maintainer for the observed preview configuration.'), []);
  assert.ok(previewGuideIssues('This runs source changes with Qwen 3.5 4B').length);
  assert.deepEqual(currentStateIssues('# Current work\n## Current evidence\nObserved facts.'), []);
  assert.ok(currentStateIssues('# Current work\n## Historical checkpoint — A43\nNext action: rerun').length);
  assert.ok(currentStateIssues(Array(202).fill('past update').join('\n')).length);
  console.log('DOCUMENTATION POLICY SELF-TEST: PASS (durable memory fields, thin routes, preview state, historical replay and bounded snapshot)');
  process.exit(0);
}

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
  'docs/documentation.md',
  'docs/development/current-work.md',
  'docs/development/roadmap.md',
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
  '## Agent fast path',
  '## Canonical owners',
  'development/current-work.md',
  'documentation.md',
]);
requireText('docs/documentation.md', [
  '## Active surfaces',
  '## Change protocol',
  '## Prohibited patterns',
]);
requireText('docs/development/current-work.md', [
  '**Type:** Mutable current-state snapshot',
  '**Authority:** Sole documentation authority for active engineering priorities and resume context',
  '## Stop conditions',
]);

const credentialMessagingFiles = ['README.md', '.env.example', 'public/index.html'];
const forbiddenCredentialClaims = [
  /embedded pilot path/i,
  /auto-fill(?:s)? a pilot key/i,
  /DeepSeek key is server default/i,
];
for (const path of credentialMessagingFiles) {
  const text = read(path);
  for (const pattern of forbiddenCredentialClaims) {
    if (pattern.test(text)) fail(`${path} contains a retired embedded-credential claim: ${pattern}`);
  }
}

// Startup documents define stable protocol only. Mutable artifacts and counts belong
// in current-work, where the generated registries below can verify them.
for (const startupPath of ['AGENTS.md', '.github/skills/maestro-v6/SKILL.md']) {
  const startupText = read(startupPath);
  if (/sim_(?:batch_)?[a-z0-9_-]+_20\d\d-/i.test(startupText)) {
    fail(`${startupPath} embeds a dated simulator artifact instead of routing to current-work`);
  }
  if (/Question bank:\s*`?\d+`? cartridges/i.test(startupText)) {
    fail(`${startupPath} embeds a mutable cartridge count instead of using discovery`);
  }
  if (/all cartridges remain pending provider-backed L3\/L4/i.test(startupText)) {
    fail(`${startupPath} embeds mutable certification status`);
  }
}

const currentWork = read('docs/development/current-work.md');
for (const issue of durableMemoryIssues(currentWork.replace(/\r\n/g, '\n'))) fail(issue);
requireText('docs/documentation.md', ['## Durable project memory', 'Prompt.md', 'Plan.md', 'Implement.md', 'Documentation.md']);
requireText('.github/skills/maestro-v6/SKILL.md', ['### Durable-memory execution loop']);
for (const issue of currentStateIssues(currentWork)) fail('docs/development/current-work.md ' + issue);
const certification = JSON.parse(read('docs/generated/cartridge-certification.json'));
const capability = JSON.parse(read('docs/generated/capability-coverage.json'));
const packageVersion = JSON.parse(read('package.json')).version;
const demoCandidate = JSON.parse(read('data/benchmarks/demo-candidate.json')).candidate || {};
const demoQualification = demoCandidate.qualification || {};
const qualificationInteractions = demoQualification.profile === 'english_demo'
  ? Number(demoQualification.expected_interactions) : 300;
assert.ok(Number.isInteger(qualificationInteractions) && qualificationInteractions > 0,
  'Documentation qualification count must come from a valid candidate profile');
const qualifiedInteractions = demoQualification.core_gate === 'PASS'
  ? Number(demoQualification.interactions || 0) : 0;
const completedLessons = Number(demoCandidate.scope?.completed_lessons || 0);
const requiredLessons = Number(demoCandidate.scope?.required_lessons || 0);
const candidateStatus = String(demoQualification.status || 'UNKNOWN').toUpperCase();
const candidateGate = String(demoQualification.core_gate || 'NOT_RECORDED').toUpperCase();
const candidateQualified = candidateStatus === 'QUALIFIED'
  && candidateGate === 'PASS'
  && demoQualification.blocks_publishing === false
  && qualifiedInteractions === qualificationInteractions
  && completedLessons === requiredLessons;
const expectedEnglishModelFact = candidateQualified
  ? `| English model evidence | \`${qualifiedInteractions}/${qualificationInteractions}\` core interaction gate passes on current Gemma4 runtime; \`${completedLessons}/${requiredLessons}\` lessons registered. |`
  : `| English model evidence | Candidate records core_gate ${candidateGate} (${qualifiedInteractions}/${qualificationInteractions} interactions); qualification ${candidateStatus}; ${completedLessons}/${requiredLessons} lessons. This is not production acceptance. |`;
const architecturePolicyText = read('docs/technical/architecture.md');
if (/generated capability matrix currently records\s+\d+\s+concepts/i.test(architecturePolicyText)) {
  fail('docs/technical/architecture.md embeds mutable capability counts instead of routing to generated evidence');
}
const simulatorGuidePolicyText = read('docs/developer/student-simulator.md');
if (/Source inventory from `data\/cartridges\/`:\s*`?\d+`? cartridges,\s*`?\d+`? concepts/i.test(simulatorGuidePolicyText)) {
  fail('docs/developer/student-simulator.md embeds a mutable source inventory instead of routing to current-work');
}
const expectedCurrentFacts = [
  `| Bank | \`${certification.summary.cartridges}\` cartridges, \`${capability.summary.concepts}\` concepts |`,
  `| Source/L0 | \`${certification.summary.l0_cleared}/${certification.summary.cartridges}\` cleared: \`${certification.summary.l0_source_verified}\` verified, \`${certification.summary.l0_source_adjudicated}\` adjudicated |`,
  `| L1 | \`${certification.summary.l1_verified}/${certification.summary.cartridges}\` green |`,
  `| L2 | \`${certification.summary.l2_verified}/${certification.summary.cartridges}\` green;`,
  expectedEnglishModelFact,
  `| Exhaustive registry | \`${certification.summary.certified}/${certification.summary.cartridges}\` certified, \`${certification.summary.pending}\` pending, \`${certification.summary.blocked}\` source-blocked; diagnostic, not the English release gate |`,
  `L3: \`${certification.summary.l3_verified}\` pass, \`${certification.summary.l3_failed}\` fail, \`${certification.summary.l3_stale}\` stale; L4: \`${certification.summary.l4_verified}\` pass, \`${certification.summary.l4_failed}\` fail, \`${certification.summary.l4_stale}\` stale`,
];
const certificationRuns = certification.cartridges.reduce((sum, row) => {
  if (row.l3.status !== 'PASS_TARGETED_FAILING_PERSONA') return sum + 4;
  if (row.l4.status !== 'PASS_LAZY_NORMAL_CHALLENGER') return sum + 3;
  return sum;
}, 0);
const cartridgeFiles = [];
for (const level of readdirSync(join(root, 'data/cartridges'))) {
  const levelPath = join(root, 'data/cartridges', level);
  if (!statSync(levelPath).isDirectory()) continue;
  for (const name of readdirSync(levelPath)) if (name.endsWith('.json')) cartridgeFiles.push(join(levelPath, name));
}
let frenchFields = 0;
let frenchReviewed = 0;
let frenchComplete = 0;
for (const file of cartridgeFiles) {
  const cart = JSON.parse(readFileSync(file, 'utf8'));
  const records = Object.values(cart.i18n?.translation_provenance || {});
  frenchFields += records.length;
  frenchReviewed += records.filter(record => record?.reviewed === true).length;
  if (cart.i18n?.fr_complete === true) frenchComplete += 1;
}
expectedCurrentFacts.push(
  `| Current certification workload | \`${certificationRuns}\` sequential runs`,
  `| French review | \`${frenchReviewed}/${frenchFields.toLocaleString('en-US')}\` provenance fields reviewed across \`${frenchComplete}/${cartridgeFiles.length}\` complete cartridges |`,
);
for (const fact of expectedCurrentFacts) {
  if (!currentWork.includes(fact)) fail(`docs/development/current-work.md is stale relative to generated evidence: ${fact}`);
}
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
  ...collectMarkdown('.github/prompts'),
  ...collectMarkdown('scripts/release/README.md'),
  ...collectMarkdown('scripts/i18n/README.md'),
  ...collectMarkdown('docs', { excludeEvidence: true }),
];
const uniqueActiveFiles = [...new Set(activeFiles)];
for (const issue of thinPromptIssues(read('.github/prompts/windows-install-bootstrap.prompt.md'))) {
  fail(`Windows bootstrap prompt ${issue}`);
}
for (const issue of previewGuideIssues(read('docs/user/partner-expert-guide.md'))) {
  fail(`Partner guide ${issue}`);
}
requireText('docs/developer/README.md', ['## Workspace Hygiene', 'Programs/Maestro', 'scripts/audit-workspace.js', 'workspace-audit.md']);
requireText('docs/generated/README.md', ['workspace-audit.{md,json}', 'scripts/audit-workspace.js']);
validateLocalLinks([
  ...uniqueActiveFiles,
  join(root, 'docs/archive/README.md'),
  join(root, 'docs/generated/README.md'),
]);

const duplicateStatusPattern = /^#{1,3}\s+.*Current (?:project )?Status\b|Current Status - Read First/im;
const forbiddenActiveReferences = [
  'docs/planning/',
  'docs/agent/',
  '../planning/',
  '../agent/',
  'docs/developer/version-history.md',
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
  'docs/planning',
  'docs/agent',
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
if (developmentDocs.join(',') !== 'docs/development/current-work.md,docs/development/roadmap.md') {
  fail(`docs/development must contain only current-work.md and roadmap.md; found: ${developmentDocs.join(', ')}`);
}

const allowedActiveDocs = new Set([
  'docs/README.md',
  'docs/documentation.md',
  'docs/development/current-work.md',
  'docs/development/roadmap.md',
  'docs/technical/api.md',
  'docs/technical/architecture.md',
  'docs/technical/cartridges.md',
  'docs/technical/llm-primary-delivery.md',
  'docs/developer/README.md',
  'docs/developer/french-review.md',
  'docs/developer/student-simulator.md',
  'docs/developer/windows-pristine-validation.md',
  'docs/user/installation.md',
  'docs/user/partner-expert-guide.md',
  'docs/user/windows-first-run.md',
  'docs/debug/README.md',
  'docs/debug/delivery-failure-classes.md',
]);
const activeDocs = collectMarkdown('docs', { excludeEvidence: true }).map(repoPath).sort();
for (const path of activeDocs) {
  if (!allowedActiveDocs.has(path)) fail(`Unclassified active document; index it or archive it: ${path}`);
  if (/20\d\d/.test(path)) fail(`Dated document must live under docs/archive/ or docs/generated/: ${path}`);
}
for (const path of allowedActiveDocs) {
  if (!activeDocs.includes(path)) fail(`Canonical active document is missing: ${path}`);
}

const archiveIndex = read('docs/archive/README.md');
for (const archivedPath of collectMarkdown('docs/archive').map(repoPath)) {
  if (archivedPath === 'docs/archive/README.md') continue;
  const target = archivedPath.slice('docs/archive/'.length);
  if (!archiveIndex.includes('](' + target + ')')) fail('Archive file is not individually routed: ' + archivedPath);
}
const docsIndex = read('docs/README.md');
for (const path of activeDocs) {
  if (path === 'docs/README.md') continue;
  const target = path.slice('docs/'.length);
  if (!docsIndex.includes(`](${target})`)) fail(`docs/README.md does not index active document: ${path}`);
}

const questionOwners = new Map();
for (const path of activeDocs) {
  if (path === 'docs/README.md') continue;
  const text = read(path);
  const question = text.match(/^> \*\*Question answered:\*\* (.+)$/m)?.[1];
  if (!question) {
    fail(`${path} is missing a Question answered declaration`);
    continue;
  }
  if (questionOwners.has(question)) fail(`${path} duplicates the question owned by ${questionOwners.get(question)}`);
  questionOwners.set(question, path);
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
for (const path of ['scripts/massive-pilot-audit.sh', 'scripts/verify-launch-e2e.sh']) {
  const source = read(path);
  if (source.includes('docs/debug')) fail(`${path} must write dated evidence under docs/generated/`);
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

console.log(`DOCUMENTATION POLICY: GREEN (${uniqueActiveFiles.length} active Markdown files checked; routing/lifecycle only, not semantic or release acceptance)`);
