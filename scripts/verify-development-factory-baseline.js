import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fingerprintDevelopmentFactoryBaseline } from '../lib/development-factory-baseline.js';

const root = mkdtempSync(join(tmpdir(), 'maestro-factory-baseline-'));
let checks = 0;
try {
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'a.js'), 'alpha');
  writeFileSync(join(root, 'src', 'b.js'), 'beta');
  const ordered = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['src/a.js', 'src/b.js'] });
  const reversed = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['src/b.js', 'src/a.js'] });
  assert.equal(ordered.sha256, reversed.sha256); checks++;
  assert.deepEqual(ordered.files.map(item => item.path), ['src/a.js', 'src/b.js']); checks++;

  writeFileSync(join(root, 'src', 'b.js'), 'beta changed');
  const changed = fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['src/a.js', 'src/b.js'] });
  assert.notEqual(ordered.sha256, changed.sha256); checks++;

  assert.throws(() => fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['../outside.js'] }), /factory_baseline:path_outside_workspace/); checks++;
  assert.throws(() => fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['missing.js'] }), /factory_baseline:file_missing/); checks++;
  assert.throws(() => fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['src/a.js', 'src/a.js'] }), /factory_baseline:duplicate_path/); checks++;
  assert.throws(() => fingerprintDevelopmentFactoryBaseline({ workspaceRoot: root, paths: ['src'] }), /factory_baseline:not_a_file/); checks++;
  console.log(`DEVELOPMENT FACTORY BASELINE: GREEN (${checks} checks; local fixtures only)`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
