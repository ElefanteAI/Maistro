import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const fail = code => { throw new Error(`factory_baseline:${code}`); };
const sha256 = value => createHash('sha256').update(value).digest('hex');

function inside(root, target) {
  const rel = relative(root, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** Hash an explicit set of source files; paths are normalized and confined to the workspace. */
export function fingerprintDevelopmentFactoryBaseline({ workspaceRoot, paths } = {}) {
  if (typeof workspaceRoot !== 'string' || !workspaceRoot.trim()) fail('workspace_required');
  if (!Array.isArray(paths) || !paths.length || paths.some(path => typeof path !== 'string' || !path.trim())) {
    fail('paths_required');
  }

  let root;
  try { root = realpathSync(workspaceRoot); } catch { fail('workspace_missing'); }
  const normalized = paths.map(value => {
    const path = value.replaceAll('\\', '/');
    if (path.startsWith('/') || isAbsolute(path) || path.split('/').some(part => !part || part === '.' || part === '..')) {
      fail('path_outside_workspace');
    }
    return path;
  }).sort();
  if (new Set(normalized).size !== normalized.length) fail('duplicate_path');

  const files = normalized.map(path => {
    const candidate = resolve(root, path);
    if (!inside(root, candidate)) fail('path_outside_workspace');
    let actual;
    try { actual = realpathSync(candidate); } catch { fail('file_missing'); }
    if (!inside(root, actual)) fail('path_outside_workspace');
    let details;
    try { details = statSync(actual); } catch { fail('file_missing'); }
    if (!details.isFile()) fail('not_a_file');
    return { path, sha256: sha256(readFileSync(actual)) };
  });
  return {
    sha256: sha256(Buffer.from(files.map(file => `${file.path}\0${file.sha256}\n`).join(''))),
    files,
  };
}
