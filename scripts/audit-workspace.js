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
const opaqueNames = new Set(['.git', 'node_modules', 'runtime', 'vendor', '.gradle', '.build', '__pycache__', '.venv']);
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
        if (opaqueNames.has(entry.name)) { excluded.push({ path, reason: 'dependency-runtime-vcs-or-cache' }); continue; }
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
    console.log('WORKSPACE AUDIT SELF-TEST: PASS (path containment, privacy classification, duplicate exclusions)'); return;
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
  const index = args.indexOf('--installed');
  if (index !== -1) report.installed = installedReport(resolve(args[index + 1]), scan);
  const referenceIndex = args.indexOf('--reference');
  if (referenceIndex !== -1) report.reference = referenceReport(resolve(args[referenceIndex + 1]));
  if (args.includes('--write')) {
    const lines = ['# Workspace Audit', '', '> **Type:** Machine-generated structural evidence', '> **Authority:** None for active status or teaching acceptance', '> **Generator:** `node scripts/audit-workspace.js --write [--installed <explicit-directory>]`', '> **Current assessment:** [current-work.md](../development/current-work.md)', '', `Observed: ${report.generated_at}. Source branch: \`${report.branch}\`; HEAD: \`${report.head}\`.`, '', report.coverage, '', '## Development folders', '', '| Folder | Purpose | Files | Tracked | Ignored | Private metadata only |', '|---|---|---:|---:|---:|---:|', ...report.folders.map(f => `| ${f.folder} | ${f.purpose} | ${f.files} | ${f.tracked} | ${f.ignored} | ${f.private} |`), '', `Opaque exclusions: ${report.excluded.map(e => e.path).join(', ')}.`, '', `Byte-identical groups: ${report.duplicates.length}. These are review leads, not deletion instructions.`, ...report.duplicates.map(d => `- ${d.paths.map(p => '\`' + p + '\`').join(' ↔ ')}`), '', `Tracked recovery files under tmp/results: ${report.tracked_recovery_material.length}; preserve them.`, '', 'Detailed inventory, exclusions and installation comparison: [workspace-audit.json](workspace-audit.json).', '', 'This is a complete structural inventory within the stated exclusions, not a line-by-line semantic audit of every source file, dependency, private log or archived claim.'];
    if (report.installed) lines.push('', '## Installed snapshot', '', `Path: \`${report.installed.root}\`. Payload entries checked: ${report.installed.payload.checked}; mismatches: ${report.installed.payload.mismatches.length}; unsafe manifest paths: ${report.installed.payload.unsafe_paths.length}.`, '', `Comparable first-party files: ${report.installed.comparison.same} byte-identical; ${report.installed.comparison.line_endings_only.length} line-ending-only differences; ${report.installed.comparison.changed.length} content differences; ${report.installed.comparison.source_only.length} source-only. ${report.installed.interpretation}`);
    if (report.reference) lines.push('', '## Additional workspace references', '', `Explicit reference root: \`${report.reference.root}\`; ${report.reference.files} non-vendor files inventoried. Nothing moved, deleted or promoted.`, '', '| Copy | Version | HEAD | Git clean (ignored files excluded) | Relationship |', '|---|---|---|---|---|', ...report.reference.copies.map(c => `| ${c.folder} | ${c.version} | ${c.head} | ${c.clean_tracked_and_untracked} | ${c.relation_to_active} |`), '', 'A clean snapshot is not current authority. Unknown ancestry is not proof of redundancy; preserve that repository and review unique history before any future consolidation.');
    writeFileSync(resolve(root, 'docs/generated/workspace-audit.json'), JSON.stringify(report, null, 2) + '\n');
    writeFileSync(resolve(root, 'docs/generated/workspace-audit.md'), lines.join('\n') + '\n');
  }
  console.log(JSON.stringify({ folders: report.folders.length, files: scan.files.length, errors: scan.errors, duplicate_groups: report.duplicates.length, tracked_recovery_files: report.tracked_recovery_material.length, installed: report.installed && { checked: report.installed.payload.checked, mismatches: report.installed.payload.mismatches, unsafe_paths: report.installed.payload.unsafe_paths, same: report.installed.comparison.same, line_endings_only: report.installed.comparison.line_endings_only.length, different: report.installed.comparison.changed.length, source_only: report.installed.comparison.source_only.length }, references: report.reference && { files: report.reference.files, copies: report.reference.copies } }, null, 2));
  if (scan.errors.length || report.installed?.errors.length || report.installed?.payload.unsafe_paths.length || report.reference?.errors.length) process.exitCode = 1;
}
run();
