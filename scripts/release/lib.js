// Shared helpers for the release-versioning scripts.
// Implements the github-release-versioning skill discipline.

import { readFile, writeFile, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = join(here, '..', '..');
export const TARGETS_PATH = join(here, 'version-targets.json');

export const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

export function parseSemver(v) {
  const m = SEMVER_RE.exec(String(v).trim());
  if (!m) throw new Error(`Not a semver: ${v}`);
  return { major: +m[1], minor: +m[2], patch: +m[3] };
}

export function compareSemver(a, b) {
  const A = parseSemver(a), B = parseSemver(b);
  return (A.major - B.major) || (A.minor - B.minor) || (A.patch - B.patch);
}

export async function loadTargets() {
  return JSON.parse(await readFile(TARGETS_PATH, 'utf8'));
}

export async function readCanonicalVersion() {
  const targets = await loadTargets();
  const src = targets.source;
  if (src.format !== 'json' || !src.field) {
    throw new Error('Only JSON canonical sources are supported (source.format=json, source.field).');
  }
  const obj = JSON.parse(await readFile(join(REPO_ROOT, src.path), 'utf8'));
  const v = obj[src.field];
  if (!v) throw new Error(`Source ${src.path} missing field ${src.field}`);
  return v;
}

export async function readChangelog() {
  return readFile(join(REPO_ROOT, 'CHANGELOG.md'), 'utf8');
}

export function findChangelogSection(changelog, version, headingRegex) {
  const lines = changelog.split('\n');
  const re = new RegExp(headingRegex, 'm');
  for (let i = 0; i < lines.length; i++) {
    const m = re.exec(lines[i]);
    if (m && m[1] === version) {
      // capture from this heading until the next ## heading or EOF
      const start = i;
      let end = lines.length;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^## \[/.test(lines[j])) { end = j; break; }
      }
      return { start, end, body: lines.slice(start, end).join('\n'), date: m[2] };
    }
  }
  return null;
}

// Regex-target replacement. Supports a pattern with ONE capture group that holds the version.
export async function regexReplaceVersion(absPath, pattern, flags, oldVersion, newVersion) {
  const text = await readFile(absPath, 'utf8');
  const re = new RegExp(pattern, flags);
  let matched = false;
  const next = text.replace(re, (whole, captured) => {
    matched = true;
    return whole.replace(captured, newVersion);
  });
  if (!matched) {
    return { changed: false, missing: true };
  }
  if (next === text) return { changed: false, missing: false };
  await writeFile(absPath, next);
  return { changed: true, missing: false };
}

// JSON-target replacement supporting nested dot paths like packages."".version
function setJsonField(obj, dotPath, value) {
  const parts = [];
  let i = 0;
  while (i < dotPath.length) {
    if (dotPath[i] === '"') {
      const end = dotPath.indexOf('"', i + 1);
      parts.push(dotPath.slice(i + 1, end));
      i = end + 1;
      if (dotPath[i] === '.') i++;
    } else {
      let dot = dotPath.indexOf('.', i);
      if (dot < 0) dot = dotPath.length;
      const seg = dotPath.slice(i, dot);
      if (seg) parts.push(seg);
      i = dot + 1;
    }
  }
  let ref = obj;
  for (let p = 0; p < parts.length - 1; p++) {
    if (!(parts[p] in ref)) return false;
    ref = ref[parts[p]];
  }
  const last = parts[parts.length - 1];
  if (!(last in ref)) return false;
  ref[last] = value;
  return true;
}

function getJsonField(obj, dotPath) {
  const parts = [];
  let i = 0;
  while (i < dotPath.length) {
    if (dotPath[i] === '"') {
      const end = dotPath.indexOf('"', i + 1);
      parts.push(dotPath.slice(i + 1, end));
      i = end + 1;
      if (dotPath[i] === '.') i++;
    } else {
      let dot = dotPath.indexOf('.', i);
      if (dot < 0) dot = dotPath.length;
      const seg = dotPath.slice(i, dot);
      if (seg) parts.push(seg);
      i = dot + 1;
    }
  }
  let ref = obj;
  for (const part of parts) {
    if (ref == null || !(part in ref)) return undefined;
    ref = ref[part];
  }
  return ref;
}

export async function jsonReplaceVersion(absPath, fieldOrFields, oldVersion, newVersion) {
  const text = await readFile(absPath, 'utf8');
  const obj = JSON.parse(text);
  const fields = Array.isArray(fieldOrFields) ? fieldOrFields : [fieldOrFields];
  let anyChange = false;
  let anyMissing = false;
  for (const field of fields) {
    const ok = setJsonField(obj, field, newVersion);
    if (!ok) { anyMissing = true; continue; }
    anyChange = true;
  }
  if (anyChange) {
    await writeFile(absPath, JSON.stringify(obj, null, 2) + '\n');
  }
  return { changed: anyChange, missing: anyMissing };
}

export async function jsonReadVersion(absPath, fieldOrFields) {
  const text = await readFile(absPath, 'utf8');
  const obj = JSON.parse(text);
  const fields = Array.isArray(fieldOrFields) ? fieldOrFields : [fieldOrFields];
  return fields.map(f => ({ field: f, value: getJsonField(obj, f) }));
}

export async function regexReadVersion(absPath, pattern, flags) {
  const text = await readFile(absPath, 'utf8');
  const re = new RegExp(pattern, flags);
  const m = re.exec(text);
  return m ? m[1] : undefined;
}

export async function* iterateCartridges(globRoot = 'data/cartridges') {
  const root = join(REPO_ROOT, globRoot);
  const sections = await readdir(root, { withFileTypes: true });
  for (const sec of sections) {
    if (!sec.isDirectory()) continue;
    const secPath = join(root, sec.name);
    const files = await readdir(secPath);
    for (const f of files) {
      if (f.endsWith('.json')) yield join(secPath, f);
    }
  }
}
