#!/usr/bin/env node
/**
 * Committed proof that LLM-failure fallback path is exercised in shipped code.
 * Forces error by using invalid DEEPSEEK key, runs targeted sim, asserts fallback response used.
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const SCRATCH = '/var/folders/01/zy_p994x7fdggxhx8wclm0840000gn/T/grok-goal-fdeb5e01e2ad/implementer';
const FALLBACK_LOG = path.join(SCRATCH, 'fallback-path.log');

const env = {
  ...process.env,
  DEEPSEEK_API_KEY: 'invalid-key-for-forcing-error-path',
  MAESTRO_URL: 'http://127.0.0.1:3199',
};

const args = [
  'student-engine/run.js',
  '-p', 'lazy',
  '-q', 's4q01',
  '--trials', '1',
  '--max-turns', '2',
  '--provider', 'deepseek',
];

console.log('Running targeted sim to exercise fallback path...');

const child = spawn('node', args, {
  cwd: projectRoot,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stdout = '';
let stderr = '';

child.stdout.on('data', (data) => {
  stdout += data.toString();
});

child.stderr.on('data', (data) => {
  stderr += data.toString();
});

child.on('close', (code) => {
  const output = stdout + '\n' + stderr;
  const fallbackUsed = output.includes('idk, maybe the slope') || output.includes('FALLBACK');
  const hasError = output.includes('error') || code !== 0;

  const result = {
    exitCode: code,
    fallbackUsed,
    hasError,
    outputSnippet: output.substring(0, 500),
  };

  console.log(JSON.stringify(result, null, 2));

  // Write to log
  import('fs').then(fs => {
    fs.writeFileSync(FALLBACK_LOG, `Fallback test result:\n${JSON.stringify(result, null, 2)}\n\nFull output:\n${output}`);
    if (fallbackUsed) {
      console.log('SUCCESS: Fallback path exercised on shipped code (used fallback response).');
      process.exit(0);
    } else {
      console.error('FAIL: Fallback path not confirmed.');
      process.exit(1);
    }
  });
});

child.on('error', (err) => {
  console.error('Spawn error:', err);
  process.exit(1);
});
