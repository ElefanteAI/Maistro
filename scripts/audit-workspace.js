#!/usr/bin/env node
// Structural evidence only: never deletes, moves, starts MAESTRO or calls a model.
import { readdirSync, readFileSync, lstatSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname, extname, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const posix = path => path.split(sep).join('/');
const opaqueNames = new Set(['.git', 'node_modules', 'runtime', 'vendor', '.gradle', '.build', '__pycache__', '.venv', 'venv', 'build-venv']);
const generated = new Set(['docs/generated/workspace-audit.json', 'docs/generated/workspace-audit.md']);
const owners = {
  '.codex': 'Development-agent configuration; not the tutoring provider',
  '.github': 'CI, thin task entrypoints and the canonical engineering skill',
  data: 'Runtime cartridges/assets/configuration; certification and private insights have distinct subowners',
  docs: 'Audience/lifecycle documentation; docs/README.md routes authority',
  Documentation: 'Upstream exam originals and navigation-only conversion; source manifest binds provenance',
  installer: 'Packaged wrappers/build/payload tooling; delegates to shared install/start engines',
  lib: 'Shared runtime and authoring capabilities; imports determine actual runtime inclusion',
  mobile: 'Preserved optional mobile implementation; activation belongs to current-work',
  public: 'Student/Tutor/Developer interface and bundled presentation assets',
  scripts: 'Verification, authoring, release and diagnostic entrypoints; not all are package scripts',
  'student-engine': 'Curated synthetic learners and evaluator; results are evidence, not acceptance authority',
  tmp: 'Local working material plus deliberately tracked diagnostic recovery tools; not disposable by name',
  '.maestro-previous-runs': 'Installed diagnostic history; preserve',
  dist: 'Generated package output; never source authority',
};
function category(path) {
  if (/(^|\/)\.env($|\.)/.test(path) && !path.endsWith('.env.example')) return 'private-configuration';
  if (/(^|\/)(data\/session-insights|student-engine\/results|\.maestro-previous-runs)\//.test(path) || /(^|\/)\.maestro-/.test(path)) return 'private-or-diagnostic-evidence';
  if (path.startsWith('docs/archive/') || path === 'CHANGELOG.md') return 'historical';
  if (path.startsWith('docs/generated/')) return 'generated';
  if (path.startsWith('Documentation/')) return 'upstream-source';
  if (path.startsWith('data/diagrams/')) return 'derived-diagram';
  if (path.startsWith('tmp/')) return 'working-material';
  return 'first-party';
}
function safeChild(base, path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || /^[A-Za-z]:/.test(path)) return null;
  const parts = path.replaceAll('\\', '/').split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || part.includes(':') || part !== part.trimEnd())) return null;
  const target = resolve(base, ...parts);
  if (!target.startsWith(resolve(base) + sep)) return null;
  let current = base;
  for (const part of parts) {
    current = resolve(current, part);
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) return null;
  }
  return target;
}
function walk(base) {
  const files = [], directories = [], excluded = [], errors = [];
  function visit(folder) {
    let entries;
    try { entries = readdirSync(folder, { withFileTypes: true }); }
    catch (error) { errors.push({ path: posix(relative(base, folder)), code: error.code }); return; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = resolve(folder, entry.name), path = posix(relative(base, full));
      if (entry.isSymbolicLink()) { excluded.push({ path, reason: 'link-not-followed' }); continue; }
      if (entry.isDirectory()) {
        if (opaqueNames.has(entry.name) || existsSync(resolve(full, 'pyvenv.cfg'))) { excluded.push({ path, reason: 'dependency-runtime-vcs-or-cache' }); continue; }
        directories.push(path); visit(full);
      } else if (entry.isFile() && !generated.has(path)) {
        try { files.push({ path, bytes: lstatSync(full).size, category: category(path) }); }
        catch (error) { errors.push({ path, code: error.code }); }
      }
    }
  }
  visit(base);
  return { files, directories, excluded, errors };
}
function git(args, input) {
  const result = spawnSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0) throw new Error(`Git audit failed: ${args[0]} (exit ${result.status})`);
  return result.stdout;
}
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
function summarize(scan) {
  const folders = [...new Set([...scan.files.map(f => f.path.includes('/') ? f.path.split('/')[0] : '(root files)'), ...scan.directories.map(d => d.split('/')[0])])].sort();
  return folders.map(folder => {
    const rows = scan.files.filter(f => folder === '(root files)' ? !f.path.includes('/') : f.path.startsWith(folder + '/'));
    return { folder, purpose: folder === '(root files)' ? 'Entrypoints, package metadata, project orientation and private configuration' : owners[folder] || 'UNCLASSIFIED: maintainer review required', files: rows.length, bytes: rows.reduce((n, r) => n + r.bytes, 0), tracked: rows.filter(r => r.tracked).length, ignored: rows.filter(r => r.ignored).length, private: rows.filter(r => r.category.startsWith('private')).length };
  });
}
function duplicates(scan) {
  const bySize = new Map();
  for (const file of scan.files) {
    if (!['first-party', 'historical', 'generated', 'derived-diagram', 'upstream-source'].includes(file.category) || !['.md', '.json', '.js', '.mjs', '.py', '.sh', '.bat', '.svg'].includes(extname(file.path)) || file.bytes === 0 || file.bytes > 5_000_000) continue;
    const bucket = bySize.get(file.bytes) || []; bucket.push(file); bySize.set(file.bytes, bucket);
  }
  const byHash = new Map();
  for (const bucket of bySize.values()) if (bucket.length > 1) for (const file of bucket) {
    const digest = hash(resolve(root, file.path)), matches = byHash.get(digest) || [];
    matches.push(file.path); byHash.set(digest, matches);
  }
  return [...byHash].filter(([, paths]) => paths.length > 1).map(([sha256, paths]) => ({ sha256, paths, interpretation: 'Byte identity only; intentional fixtures/derived copies are not deletion candidates' }));
}
function installedReport(base, source) {
  const scan = walk(base), manifestPath = resolve(base, 'payload-manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  const payload = { manifest_present: !!manifest, checked: 0, mismatches: [], unsafe_paths: [], private_paths_skipped: 0 };
  for (const file of manifest?.files || []) {
    if (typeof file.path === 'string' && category(file.path.replaceAll('\\', '/')).startsWith('private')) { payload.private_paths_skipped++; continue; }
    const target = safeChild(base, file.path);
    if (!target) { payload.unsafe_paths.push(file.path); continue; }
    payload.checked++;
    if (!existsSync(target)) payload.mismatches.push({ path: file.path, reason: 'missing' });
    else if (!lstatSync(target).isFile()) payload.mismatches.push({ path: file.path, reason: 'not-file' });
    else if (hash(target) !== file.sha256) payload.mismatches.push({ path: file.path, reason: 'different-from-packaged-manifest' });
  }
  const shared = source.files.filter(f => (f.category === 'first-party') && /^(lib\/|public\/|data\/cartridges\/|server\.js$|install\.py$|start\.py$|maestro_model_ownership\.py$)/.test(f.path));
  const comparison = { same: 0, line_endings_only: [], changed: [], source_only: [] };
  for (const file of shared) {
    const target = safeChild(base, file.path);
    if (!target || !existsSync(target)) comparison.source_only.push(file.path);
    else if (hash(target) === hash(resolve(root, file.path))) comparison.same++;
    else if (['.js', '.html', '.json', '.py', '.css', '.svg'].includes(extname(file.path)) && readFileSync(target, 'utf8').replaceAll('\r\n', '\n') === readFileSync(resolve(root, file.path), 'utf8').replaceAll('\r\n', '\n')) comparison.line_endings_only.push(file.path);
    else comparison.changed.push(file.path);
  }
  return { root: base, folders: summarize(scan), excluded: scan.excluded, errors: scan.errors, payload, comparison, interpretation: 'The installation is an independent deployed snapshot, not a redundant development checkout. Differences are not automatically defects.' };
}
function referenceReport(base) {
  const scan = walk(base), copies = [];
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const folder = resolve(base, entry.name);
    if (!existsSync(resolve(folder, '.git'))) continue;
    const inspect = args => {
      const result = spawnSync('git', ['-C', folder, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
      return result.status === 0 ? result.stdout.trim() : null;
    };
    const head = inspect(['rev-parse', 'HEAD']);
    const status = inspect(['status', '--porcelain=v1', '--untracked-files=all']);
    const relation = head && spawnSync('git', ['merge-base', '--is-ancestor', head, 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true });
    const packagePath = resolve(folder, 'package.json');
    copies.push({ folder: entry.name, head, version: existsSync(packagePath) ? JSON.parse(readFileSync(packagePath, 'utf8')).version : null, clean_tracked_and_untracked: status === null ? null : status === '', relation_to_active: relation?.status === 0 ? 'ancestor of active HEAD' : relation?.status === 1 ? 'not an ancestor of active HEAD' : 'unknown: commit unavailable or Git comparison failed', note: 'Ignored configuration/evidence may exist even when Git reports clean. Preserve; do not merge or delete by default.' });
  }
  return { root: base, files: scan.files.length, folders: summarize(scan).map(f => ({ ...f, purpose: copies.some(c => c.folder === f.folder) ? 'Historical Git reference copy; canonical active checkout is elsewhere' : 'Local visualization, dependency staging or diagnostic support; not project authority', tracked: undefined, ignored: undefined })), copies, directories: scan.directories.filter(d => !category(d + '/').startsWith('private')), excluded: scan.excluded, errors: scan.errors };
}
function documentationKind(p, fileCategory = '') {
  if (fileCategory.startsWith('private')) return 'diagnostic-artifact';
  if (/^(?:tmp|dist)\//.test(p)) return 'working-or-packaged-evidence';
  if (/^(?:data\/benchmarks|student-engine\/results)\//.test(p) || p === '--target-progress.txt') return 'diagnostic-artifact';
  if (/^Documentation\//.test(p)) return p.endsWith('.md') ? 'source-navigation' : 'original-source';
  if (/^docs\/archive\//.test(p) && p !== 'docs/archive/README.md') return 'historical-reference';
  if (/^docs\/generated\//.test(p) && p !== 'docs/generated/README.md') return 'generated-snapshot';
  if (/^\.codex\//.test(p)) return 'agent-configuration';
  if (p === 'CHANGELOG.md') return 'release-history';
  if (p === 'docs/development/current-work.md') return 'current-state';
  if (p === 'docs/development/roadmap.md') return 'future-outcome';
  if (p.endsWith('.md') && (/^docs\//.test(p) || ['README.md', 'AGENTS.md', '.github/skills/maestro-v6/SKILL.md', '.github/prompts/windows-install-bootstrap.prompt.md', 'scripts/release/README.md', 'scripts/i18n/README.md'].includes(p))) return 'active-reference';
  return 'unclassified-document';
}
function documentationOwner(p, kind) {
  if (kind === 'historical-reference') {
    if (/adjudications|source-conflict|source-solution/.test(p)) return 'docs/technical/cartridges.md';
    if (/\/agent\//.test(p)) return '.github/skills/maestro-v6/SKILL.md';
    if (/simulator|simulation/.test(p)) return 'docs/developer/student-simulator.md';
    if (/documentation-strategy/.test(p)) return 'docs/documentation.md';
    if (/fr-review|fr-reviewer|i18n/.test(p)) return 'docs/developer/french-review.md';
    if (/release-version|version-history/.test(p)) return 'scripts/release/README.md';
    if (/architecture|orchestrator|coherence|insights|experience|resilience/.test(p)) return 'docs/technical/architecture.md';
    if (/install|worktree/.test(p)) return 'docs/developer/README.md';
    return 'docs/development/current-work.md';
  }
  if (kind === 'unclassified-document') return 'docs/documentation.md';
  if (kind === 'generated-snapshot') return 'docs/generated/README.md';
  if (['original-source', 'source-navigation'].includes(kind)) return 'docs/technical/cartridges.md';
  if (kind === 'agent-configuration') return 'docs/developer/README.md';
  if (['working-or-packaged-evidence', 'diagnostic-artifact'].includes(kind)) return 'docs/development/current-work.md';
  return p;
}
function documentationInventory(scan) {
  const records = [];
  // Include this generated index without recursively reading or hashing its previous output.
  const ownPath = 'docs/generated/workspace-audit.md';
  const files = [...scan.files.filter(f => f.path !== ownPath), { path: ownPath, bytes: null, inventory_self: true }];
  for (const f of files) {
    const p = f.path;
    if (!/\.(?:md|mdx|rst|adoc|txt|pdf|docx|doc|pptx|odt|rtf)$/i.test(p)
      && !/^\.codex\/(?:config|agents\/[^/]+)\.toml$/.test(p)) continue;
    const kind = documentationKind(p, f.category || ''), owner = documentationOwner(p, kind);
    const metadataOnly = ['working-or-packaged-evidence', 'diagnostic-artifact', 'original-source', 'source-navigation', 'agent-configuration', 'unclassified-document'].includes(kind) || f.inventory_self === true;
    const content = metadataOnly ? '' : readFileSync(resolve(root, p), 'utf8');
    const title = content.match(/^#\s+(.+)$/m)?.[1] || p.split('/').at(-1);
    const question = content.match(/^>\s*\*\*Question answered:\*\*\s*(.+)$/m)?.[1];
    const rawAuthority = content.match(/^>\s*\*\*Authority(?:\s*\+\s*Verify)?:\*\*\s*(.+)$/m)?.[1] || null;
    const history = ['historical-reference', 'release-history'].includes(kind);
    const evidence = ['generated-snapshot', 'working-or-packaged-evidence', 'diagnostic-artifact'].includes(kind);
    records.push({
      path: p, kind, bytes: f.bytes,
      purpose: f.inventory_self ? 'Workspace and file-level documentation inventory' : kind === 'unclassified-document' ? 'Unclassified document; owner review required before use' : question && !history ? question
        : kind === 'original-source' ? 'Original exam/source document: ' + title
        : kind === 'source-navigation' ? 'Navigation conversion; verify mathematics in the original source: ' + title
        : kind === 'agent-configuration' ? 'Development-agent configuration; not product tutor policy: ' + title
        : history ? 'Historical inquiry: ' + title
        : evidence ? 'Inspect the named snapshot/run artifact: ' + title
        : title,
      audience: /^docs\/user\//.test(p) || p === 'README.md' ? 'User / maintainer' : history ? 'Named historical investigator' : 'Maintainer / assigned agent',
      owner,
      effective_authority: kind === 'unclassified-document' ? 'None until classified by a current owner' : history ? 'Historical evidence only; embedded commands/authority claims are inactive'
        : evidence ? 'Artifact evidence only; never a current plan or release approval'
        : kind === 'original-source' ? 'Upstream source; conflicts require adjudication'
        : kind === 'source-navigation' ? 'Navigation only; not mathematical authority'
        : kind === 'agent-configuration' ? 'Configuration for its host; not proof of actual host selection'
        : rawAuthority || 'Question-scoped repository entrypoint/procedure; status remains in current-work',
      load_when: history ? 'A current owner names this historical question'
        : evidence ? 'A current investigation names this exact artifact and checks its identity'
        : kind === 'agent-configuration' ? 'Inspecting development-agent configuration'
        : ['original-source','source-navigation'].includes(kind) ? 'Verifying or authoring affected source content'
        : p === 'docs/development/current-work.md' ? 'Resuming current project work'
        : 'The documentation map or assigned task selects this question',
      verification_route: history ? 'Check the archive index and cited original evidence; the current owner decides applicability'
        : kind === 'generated-snapshot' ? 'docs/generated/README.md names the generator; compare runtime/source/artifact identity before acceptance'
        : ['original-source', 'source-navigation'].includes(kind) ? 'docs/technical/cartridges.md source authority and adjudication procedure'
        : kind === 'agent-configuration' ? 'Inspect the selected host configuration and actual model/run metadata'
        : ['diagnostic-artifact', 'working-or-packaged-evidence'].includes(kind) ? 'Use the owning run artifact, manifest and identity; metadata listing does not validate private content'
        : kind === 'unclassified-document' ? 'docs/documentation.md classification review required; no authority assigned'
        : 'npm run verify:docs for routing; verify the specific claim against its owning implementation or executable runbook',
      freshness: history ? 'Preserved historical record; do not update as current instructions'
        : evidence ? 'Dated snapshot; verify provenance and known invalidations before reuse'
        : 'Role classified; content changes and semantic claims require owning verification',
      content_review: metadataOnly ? 'Metadata only; no private/artifact/source-content validation claimed' : 'Text indexed for question/role; indexing alone is not semantic acceptance',
      sha256: metadataOnly ? null : createHash('sha256').update(content).digest('hex'),
    });
  }
  const counts = {};
  for (const f of records) counts[f.kind] = (counts[f.kind] || 0) + 1;
  return { total: records.length, counts, records, scope: 'All documentation-like files in non-vendor scan, including individually indexed working/diagnostic paths. Dependency/runtime exclusions remain in excluded; no private log or original binary content was read.' };
}


function run() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) {
    assert.equal(safeChild(root, '../escape'), null); assert.equal(safeChild(root, '..\\escape'), null);
    assert.equal(safeChild(root, '/absolute'), null); assert.equal(safeChild(root, 'C:\\escape'), null);
    assert.equal(safeChild(root, 'docs/README.md:stream'), null); assert.equal(safeChild(root, '.. /escape'), null);
    assert.equal(safeChild(root, 'docs/README.md'), resolve(root, 'docs/README.md'));
    assert.equal(category('.env'), 'private-configuration'); assert.equal(category('.env.local'), 'private-configuration');
    assert.equal(category('.env.example'), 'first-party'); assert.equal(category('student-engine/results/user.json'), 'private-or-diagnostic-evidence');
    assert.equal(category('old-copy/student-engine/results/user.json'), 'private-or-diagnostic-evidence');
    assert.equal(category('docs/archive/old.md'), 'historical'); assert.equal(category('tmp/trace-live-learning.mjs'), 'working-material');
    assert.deepEqual(duplicates({ files: [{ path: '.env', bytes: 5, category: 'private-configuration' }] }), []);
    assert.equal(documentationKind('docs/archive/agent/old.md'), 'historical-reference');
    assert.equal(documentationKind('docs/development/current-work.md'), 'current-state');
    assert.equal(documentationKind('tmp/build/README.md'), 'working-or-packaged-evidence');
    assert.equal(documentationKind('Documentation/exam.docx'), 'original-source');
    assert.equal(documentationOwner('docs/archive/agent/old.md', 'historical-reference'), '.github/skills/maestro-v6/SKILL.md');
    assert.equal(documentationKind('.maestro-private.txt', 'private-or-diagnostic-evidence'), 'diagnostic-artifact');
    assert.equal(documentationKind('notes.pdf', 'first-party'), 'unclassified-document');
    assert.equal(documentationKind('notes.txt', 'first-party'), 'unclassified-document');
    const privateIndex = documentationInventory({ files: [{ path: '.maestro-NONEXISTENT-private.txt', bytes: 12, category: 'private-or-diagnostic-evidence' }, { path: 'unknown-NONEXISTENT.pdf', bytes: 12, category: 'first-party' }] });
    assert.ok(privateIndex.records.every(row => row.sha256 === null));
    assert.ok(privateIndex.records.every(row => row.verification_route));
    assert.ok(privateIndex.records.some(row => row.path === 'docs/generated/workspace-audit.md'));
    console.log('WORKSPACE AUDIT SELF-TEST: PASS (path containment, privacy, duplicates, documentation roles)'); return;
  }
  for (let i = 0; i < args.length; i++) {
    if (['--installed', '--reference'].includes(args[i])) { if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`${args[i]} needs an explicit directory`); i++; }
    else if (args[i] !== '--write') throw new Error(`Unknown option: ${args[i]}`);
  }
  const scan = walk(root), tracked = new Set(git(['ls-files', '-z']).split('\0').filter(Boolean));
  const ignoreResult = spawnSync('git', ['check-ignore', '--stdin', '-z'], { cwd: root, input: scan.files.map(f => f.path).join('\0') + '\0', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (![0, 1].includes(ignoreResult.status)) throw new Error('Cannot establish ignored-file classification');
  const ignored = new Set(ignoreResult.stdout.split('\0').filter(Boolean));
  for (const file of scan.files) { file.tracked = tracked.has(file.path); file.ignored = ignored.has(file.path); }
  const report = {
    kind: 'maestro-structural-workspace-audit-v1', generated_at: new Date().toISOString(), root,
    authority: 'Generated structural evidence, not semantic review or product acceptance',
    coverage: 'Metadata for non-vendor directories; no symlink traversal, model calls, deletions, moves, secret or transcript content reads. Binary contents excluded from duplicate analysis. Payload files are hashed only against an explicit installed manifest.',
    head: git(['rev-parse', 'HEAD']).trim(), branch: git(['branch', '--show-current']).trim(),
    remote_names: git(['remote']).trim().split('\n').filter(Boolean),
    folders: summarize(scan), directories: scan.directories.filter(d => !category(d + '/').startsWith('private')),
    excluded: scan.excluded, errors: scan.errors, duplicates: duplicates(scan),
    files: scan.files.filter(f => !f.category.startsWith('private')),
    tracked_recovery_material: scan.files.filter(f => f.tracked && /^(tmp\/|student-engine\/results\/)/.test(f.path)).map(f => f.path),
  };
  report.documentation = documentationInventory(scan);
  const index = args.indexOf('--installed');
  if (index !== -1) report.installed = installedReport(resolve(args[index + 1]), scan);
  const referenceIndex = args.indexOf('--reference');
  if (referenceIndex !== -1) report.reference = referenceReport(resolve(args[referenceIndex + 1]));
  if (args.includes('--write')) {
    const lines = ['# Workspace Audit', '', '> **Type:** Machine-generated structural evidence', '> **Authority:** None for active status or teaching acceptance', '> **Generator:** `node scripts/audit-workspace.js --write [--installed <explicit-directory>]`', '> **Current assessment:** [current-work.md](../development/current-work.md)', '', `Observed: ${report.generated_at}. Source branch: \`${report.branch}\`; HEAD: \`${report.head}\`.`, '', report.coverage, '', '## Development folders', '', '| Folder | Purpose | Files | Tracked | Ignored | Private metadata only |', '|---|---|---:|---:|---:|---:|', ...report.folders.map(f => `| ${f.folder} | ${f.purpose} | ${f.files} | ${f.tracked} | ${f.ignored} | ${f.private} |`), '', `Opaque exclusions: ${report.excluded.map(e => e.path).join(', ')}.`, '', `Byte-identical groups: ${report.duplicates.length}. These are review leads, not deletion instructions.`, ...report.duplicates.map(d => `- ${d.paths.map(p => '\`' + p + '\`').join(' ↔ ')}`), '', `Tracked recovery files under tmp/results: ${report.tracked_recovery_material.length}; preserve them.`, '', 'Detailed inventory, exclusions and installation comparison: [workspace-audit.json](workspace-audit.json).', '', 'This is a complete structural inventory within the stated exclusions, not a line-by-line semantic audit of every source file, dependency, private log or archived claim.'];
    const docCell = value => String(value).replaceAll('|', '/').replaceAll('\n', ' ');
    const firstPartyDocs = report.documentation.records.filter(f => !['working-or-packaged-evidence', 'diagnostic-artifact'].includes(f.kind));
    lines.push('', '## Documentation classification', '', report.documentation.scope, '',
      'Every item has a purpose, audience, effective authority, current owner and retrieval trigger in workspace-audit.json. Working/diagnostic entries are individually listed there without treating their contents as instructions.',
      '', '| Role | Files |', '|---|---:|', ...Object.entries(report.documentation.counts).map(([kind, count]) => '| ' + kind + ' | ' + count + ' |'),
      '', 'Indexing is not semantic verification. Archived authority claims are historical; generated evidence is a dated snapshot, not release approval.',
      '', '| File | Purpose | Role / current owner |', '|---|---|---|',
      ...firstPartyDocs.map(f => '| [' + docCell(f.path) + '](<../../' + f.path + '>) | ' + docCell(f.purpose) + ' | ' + docCell(f.kind) + ' → [' + docCell(f.owner) + '](<../../' + f.owner + '>) |'));
    if (report.installed) lines.push('', '## Installed snapshot', '', `Path: \`${report.installed.root}\`. Payload entries checked: ${report.installed.payload.checked}; mismatches: ${report.installed.payload.mismatches.length}; unsafe manifest paths: ${report.installed.payload.unsafe_paths.length}.`, '', `Comparable first-party files: ${report.installed.comparison.same} byte-identical; ${report.installed.comparison.line_endings_only.length} line-ending-only differences; ${report.installed.comparison.changed.length} content differences; ${report.installed.comparison.source_only.length} source-only. ${report.installed.interpretation}`);
    if (report.reference) lines.push('', '## Additional workspace references', '', `Explicit reference root: \`${report.reference.root}\`; ${report.reference.files} non-vendor files inventoried. Nothing moved, deleted or promoted.`, '', '| Copy | Version | HEAD | Git clean (ignored files excluded) | Relationship |', '|---|---|---|---|---|', ...report.reference.copies.map(c => `| ${c.folder} | ${c.version} | ${c.head} | ${c.clean_tracked_and_untracked} | ${c.relation_to_active} |`), '', 'A clean snapshot is not current authority. Unknown ancestry is not proof of redundancy; preserve that repository and review unique history before any future consolidation.');
    writeFileSync(resolve(root, 'docs/generated/workspace-audit.json'), JSON.stringify(report, null, 2) + '\n');
    writeFileSync(resolve(root, 'docs/generated/workspace-audit.md'), lines.join('\n') + '\n');
  }
  console.log(JSON.stringify({ folders: report.folders.length, files: scan.files.length, errors: scan.errors, duplicate_groups: report.duplicates.length, tracked_recovery_files: report.tracked_recovery_material.length, installed: report.installed && { checked: report.installed.payload.checked, mismatches: report.installed.payload.mismatches, unsafe_paths: report.installed.payload.unsafe_paths, same: report.installed.comparison.same, line_endings_only: report.installed.comparison.line_endings_only.length, different: report.installed.comparison.changed.length, source_only: report.installed.comparison.source_only.length }, references: report.reference && { files: report.reference.files, copies: report.reference.copies } }, null, 2));
  if (scan.errors.length || report.installed?.errors.length || report.installed?.payload.unsafe_paths.length || report.reference?.errors.length) process.exitCode = 1;
}
run();
