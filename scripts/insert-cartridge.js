#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const inputIndex = args.indexOf('--from');
const input = inputIndex >= 0 ? args[inputIndex + 1] : null;
if (!input) throw new Error('Usage: npm run insert:cartridge -- --from <blueprint.json> [--dry-run]');

const blueprint = JSON.parse(fs.readFileSync(input, 'utf8'));
execFileSync(process.execPath, ['scripts/check-cartridge-onboarding.js', '--from', input], { stdio: 'pipe' });
const cartridgeText = execFileSync(process.execPath, ['scripts/build-cartridge.js', '--from', input, '--dry-run'], {
  encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
});
const cartridge = JSON.parse(cartridgeText);
const target = path.join('data', 'cartridges', blueprint.level, `${cartridge.question_id}.json`);
const manifestPath = 'data/certification/source-certification.json';
const stagedCartridge = path.join('data', 'cartridges', `.insert-${process.pid}.json`);
fs.writeFileSync(stagedCartridge, cartridgeText, { flag: 'wx' });

let manifestText;
try {
  manifestText = execFileSync(process.execPath, [
    'scripts/register-cartridge-source.js', '--cartridge', stagedCartridge, '--manifest', manifestPath, '--dry-run',
  ], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
} finally {
  fs.rmSync(stagedCartridge, { force: true });
}

if (args.includes('--dry-run')) {
  console.log(`CARTRIDGE INSERTION: READY (${cartridge.question_id}; no files written)`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(target), { recursive: true });
const stagedTarget = `${target}.tmp-${process.pid}`;
const stagedManifest = `${manifestPath}.tmp-insert-${process.pid}`;
const manifestBackup = `${manifestPath}.bak-insert-${process.pid}`;
const generatedPaths = ['capability-coverage', 'l1-certification', 'l2-replays', 'cartridge-certification']
  .flatMap(name => [`docs/generated/${name}.json`, `docs/generated/${name}.md`]);
const generatedBefore = new Map(generatedPaths.map(file => [file, fs.readFileSync(file)]));
fs.writeFileSync(stagedTarget, cartridgeText, { flag: 'wx' });
fs.writeFileSync(stagedManifest, manifestText, { flag: 'wx' });
try {
  fs.renameSync(manifestPath, manifestBackup);
  fs.renameSync(stagedTarget, target);
  fs.renameSync(stagedManifest, manifestPath);
  if (args.includes('--simulate-gate-failure')) throw new Error('simulated post-commit gate failure');
  for (const script of [
    'scripts/verify-capability-coverage.js',
    'scripts/verify-l1-certification.js',
    'scripts/verify-l2-replays.js',
    'scripts/verify-cartridge-certification.js',
  ]) execFileSync(process.execPath, [script, '--write'], { stdio: 'pipe', maxBuffer: 20 * 1024 * 1024 });
  for (const script of [
    'scripts/verify-cartridge-compiler.js',
    'scripts/verify-capability-coverage.js',
    'scripts/verify-l1-certification.js',
    'scripts/verify-l2-replays.js',
    'scripts/verify-cartridge-certification.js',
  ]) execFileSync(process.execPath, [script], { stdio: 'pipe', maxBuffer: 20 * 1024 * 1024 });
  fs.rmSync(manifestBackup);
} catch (error) {
  fs.rmSync(target, { force: true });
  for (const [file, content] of generatedBefore) fs.writeFileSync(file, content);
  fs.rmSync(manifestPath, { force: true });
  if (fs.existsSync(manifestBackup)) fs.renameSync(manifestBackup, manifestPath);
  fs.rmSync(stagedTarget, { force: true });
  fs.rmSync(stagedManifest, { force: true });
  throw error;
}
console.log(`CARTRIDGE INSERTION: COMPLETE (${target}; deterministic evidence current; L0/L3/L4 pending)`);
